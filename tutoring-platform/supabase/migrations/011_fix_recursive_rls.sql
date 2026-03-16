-- ============================================================
-- Migration 011: Fix recursive RLS on conversation tables
--
-- Root cause: conv_members_read queries conversation_members
-- inside its own USING clause → each row evaluation re-triggers
-- the same policy → infinite recursion → Postgres 500.
--
-- The same issue cascades to:
--   - conversations_read    (queries conv_members → recursion)
--   - conv_messages_read    (queries conv_members → recursion)
--   - conv_messages_insert  (queries conv_members → recursion)
--
-- Fix: one SECURITY DEFINER helper (is_conv_member) that reads
-- conversation_members WITHOUT triggering RLS, used in all
-- policies that need to check "is this user a member?".
-- ============================================================

-- ── Helper ────────────────────────────────────────────────
-- SECURITY DEFINER + STABLE so Postgres can cache it per row.
CREATE OR REPLACE FUNCTION public.is_conv_member(p_conv_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = p_conv_id
      AND user_id = auth.uid()
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_conv_member(UUID) TO authenticated;

-- ── conversations ──────────────────────────────────────────
DROP POLICY IF EXISTS "conversations_read" ON public.conversations;
CREATE POLICY "conversations_read" ON public.conversations
  FOR SELECT TO authenticated
  USING (
    public.is_conv_member(conversations.id)
    OR get_user_role() = 'admin'
  );

-- ── conversation_members ───────────────────────────────────
-- Drop the self-recursive policy and replace it.
DROP POLICY IF EXISTS "conv_members_read" ON public.conversation_members;
CREATE POLICY "conv_members_read" ON public.conversation_members
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_conv_member(conversation_members.conversation_id)
    OR get_user_role() = 'admin'
  );

-- Also clean up insert policies (008 may or may not have run).
-- All member inserts now go through SECURITY DEFINER RPCs (009/010),
-- so a simple "you can add yourself" policy is sufficient.
DROP POLICY IF EXISTS "conv_members_insert"           ON public.conversation_members;
DROP POLICY IF EXISTS "conv_members_insert_self"      ON public.conversation_members;
DROP POLICY IF EXISTS "conv_members_insert_by_member" ON public.conversation_members;

CREATE POLICY "conv_members_insert_self" ON public.conversation_members
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- ── conversation_messages ──────────────────────────────────
DROP POLICY IF EXISTS "conv_messages_read" ON public.conversation_messages;
CREATE POLICY "conv_messages_read" ON public.conversation_messages
  FOR SELECT TO authenticated
  USING (
    public.is_conv_member(conversation_messages.conversation_id)
    OR get_user_role() = 'admin'
  );

DROP POLICY IF EXISTS "conv_messages_insert" ON public.conversation_messages;
CREATE POLICY "conv_messages_insert" ON public.conversation_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.is_conv_member(conversation_messages.conversation_id)
  );
