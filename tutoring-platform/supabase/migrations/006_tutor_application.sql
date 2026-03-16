-- ============================================================
-- Migration 006: Tutor Application & Interview System
-- Adds application_status and interview_answers to tutor_profiles.
-- Tutors must complete an application questionnaire before being
-- approved. Until approved, they have restricted platform access.
-- ============================================================

ALTER TABLE public.tutor_profiles
  ADD COLUMN IF NOT EXISTS application_status TEXT NOT NULL DEFAULT 'pending_interview'
    CHECK (application_status IN ('pending_interview', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS interview_answers JSONB DEFAULT NULL;

-- Backfill: existing verified tutors are already approved
UPDATE public.tutor_profiles
SET application_status = 'approved'
WHERE is_verified = true;

-- Index for quick filtering of pending applications
CREATE INDEX IF NOT EXISTS idx_tutor_profiles_application_status
  ON public.tutor_profiles(application_status);
