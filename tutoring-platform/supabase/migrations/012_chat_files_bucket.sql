-- ============================================================
-- Migration 012: Create/fix chat-files storage bucket
--
-- The bucket must be public = true so that getPublicUrl() links
-- work when recipients open attached files.
-- Paths are UUIDs so they are not guessable by outsiders.
-- ============================================================

-- Create the bucket (or make it public if it already exists)
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-files', 'chat-files', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Upload policy: any authenticated user can upload
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename  = 'objects'
      AND policyname = 'chat_files_auth_upload'
  ) THEN
    CREATE POLICY "chat_files_auth_upload" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'chat-files');
  END IF;
END;
$$;

-- Read policy: any authenticated user can read (paths contain conv UUID)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename  = 'objects'
      AND policyname = 'chat_files_participant_read'
  ) THEN
    CREATE POLICY "chat_files_participant_read" ON storage.objects
      FOR SELECT TO authenticated
      USING (bucket_id = 'chat-files');
  END IF;
END;
$$;
