-- ============================================================
-- Migration 013: Message editing
--
-- Adds edited_at column and an UPDATE policy so users can
-- edit their own text messages.
-- REPLICA IDENTITY FULL lets Supabase Realtime broadcast
-- UPDATE events with column filters (conversation_id).
-- ============================================================

ALTER TABLE public.conversation_messages
  ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;

ALTER TABLE public.conversation_messages REPLICA IDENTITY FULL;

CREATE POLICY "conv_messages_update_own" ON public.conversation_messages
  FOR UPDATE TO authenticated
  USING  (sender_id = auth.uid() AND type = 'text')
  WITH CHECK (sender_id = auth.uid() AND type = 'text');
