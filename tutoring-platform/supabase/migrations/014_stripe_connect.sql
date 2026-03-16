-- ============================================================
-- Migration 014: Stripe Connect
--
-- Adds a stripe_account_id column to tutor_profiles so we can
-- store the mapping between a TutorConnect user and their
-- Stripe Connect account (created via the V2 accounts API).
-- ============================================================

-- Add the Stripe Connect account ID to tutor profiles.
-- This is the acct_... ID returned by Stripe when the connected account is created.
ALTER TABLE public.tutor_profiles
  ADD COLUMN IF NOT EXISTS stripe_account_id TEXT;

-- Index so we can quickly look up a tutor by their Stripe account ID.
-- This is used in the webhook handler to find the right tutor when Stripe
-- notifies us of requirement or capability changes.
CREATE INDEX IF NOT EXISTS idx_tutor_profiles_stripe_account_id
  ON public.tutor_profiles (stripe_account_id);
