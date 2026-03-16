-- ============================================================
-- Migration 007: Add INSERT policy for tutors on tutor_profiles
-- Without this, new tutors cannot create their own profile row
-- at registration time (RLS denied silently), so interview
-- answers were never saved and admin saw no applications.
-- ============================================================

CREATE POLICY "tutor_profiles_insert_own" ON public.tutor_profiles
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND get_user_role() = 'tutor');
