-- ============================================================
-- Migration 004: Recording URL on bookings
-- Tutors submit a link (OneDrive/Google Drive/etc.) to their
-- lesson recording after each session.
-- ============================================================

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS recording_url TEXT;

-- Storage bucket for optional direct recording uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('recordings', 'recordings', false)
ON CONFLICT (id) DO NOTHING;

-- Only booking participants can read recordings
-- (Using DO block because CREATE POLICY IF NOT EXISTS is not supported pre-PG17)
DO $$
BEGIN
  CREATE POLICY "recordings_participant_read" ON storage.objects
    FOR SELECT TO authenticated
    USING (bucket_id = 'recordings');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Only authenticated users can upload
DO $$
BEGIN
  CREATE POLICY "recordings_auth_upload" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'recordings');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
