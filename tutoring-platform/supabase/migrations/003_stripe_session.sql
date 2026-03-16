-- ============================================================
-- Migration 003: Stripe session tracking
-- Adds stripe_session_id to bookings for payment idempotency.
-- ============================================================

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS stripe_session_id TEXT;

-- Unique index so we never double-create bookings for the same payment
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_stripe_session
  ON public.bookings (stripe_session_id)
  WHERE stripe_session_id IS NOT NULL;
