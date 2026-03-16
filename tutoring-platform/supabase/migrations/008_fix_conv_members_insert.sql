-- ============================================================
-- Migration 008: Fix conversation_members INSERT policies
--
-- The original conv_members_insert policy has a circular RLS
-- dependency: its EXISTS subquery reads `conversations`, which
-- is guarded by conversations_read (requires membership).
-- During the first member insert no membership exists yet, so
-- the subquery is blocked, causing the entire INSERT to fail.
--
-- Fix: split into two separate permissive policies.
--   1. conv_members_insert_self  — any authenticated user can
--      add themselves (no subqueries, always safe).
--   2. conv_members_insert_by_member — once you are a member
--      you can add others.  The subquery only reads your own
--      rows in conversation_members (user_id = auth.uid()),
--      which is always allowed by conv_members_read.
-- ============================================================

-- Drop the old combined policy
DROP POLICY IF EXISTS "conv_members_insert" ON public.conversation_members;

-- Policy 1: insert yourself into any conversation
CREATE POLICY "conv_members_insert_self" ON public.conversation_members
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Policy 2: existing members can add others (e.g. creator adds tutor/parent)
CREATE POLICY "conv_members_insert_by_member" ON public.conversation_members
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversation_members cm
      WHERE cm.conversation_id = conversation_members.conversation_id
        AND cm.user_id = auth.uid()
    )
  );
