-- ============================================================
-- Migration 002: Parent-Child Link Requests
-- Adds status workflow to parent_student_links so students
-- must confirm before a link becomes active.
-- Also adds email and username fields to profiles.
-- ============================================================

-- Add email and username to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS username TEXT;

-- Unique index on username (only when set)
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username
  ON public.profiles (username)
  WHERE username IS NOT NULL;

-- Add status to parent_student_links
-- Existing rows (created without status) default to 'accepted'
ALTER TABLE public.parent_student_links
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'accepted'
  CHECK (status IN ('pending', 'accepted', 'rejected'));

-- Update handle_new_user to also store email
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name, avatar_url, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'role', 'student'),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    NULL,
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ language 'plpgsql' SECURITY DEFINER;

-- Allow students to update (accept/reject) link requests sent to them
DROP POLICY IF EXISTS "links_update_student" ON public.parent_student_links;
CREATE POLICY "links_update_student" ON public.parent_student_links
  FOR UPDATE TO authenticated
  USING (student_id = auth.uid() AND get_user_role() = 'student');

-- Allow students to delete (reject) link requests sent to them
DROP POLICY IF EXISTS "links_delete_student" ON public.parent_student_links;
CREATE POLICY "links_delete_student" ON public.parent_student_links
  FOR DELETE TO authenticated
  USING (student_id = auth.uid() AND get_user_role() = 'student');

-- Allow parents to delete (cancel) their own pending requests
DROP POLICY IF EXISTS "links_delete_parent" ON public.parent_student_links;
CREATE POLICY "links_delete_parent" ON public.parent_student_links
  FOR DELETE TO authenticated
  USING (parent_id = auth.uid() AND get_user_role() = 'parent');

-- Index for fast lookup of pending requests by student
CREATE INDEX IF NOT EXISTS idx_links_student_status
  ON public.parent_student_links (student_id, status);
