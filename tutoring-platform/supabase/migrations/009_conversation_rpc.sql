-- ============================================================
-- Migration 009: Server-side RPCs for conversation creation
--
-- The client-side sequential INSERT approach is brittle because
-- every INSERT goes through PostgREST as a separate HTTP request
-- (separate transaction). The conv_members_insert RLS policy
-- has a circular dependency: to add a second member the policy
-- needs to confirm you're already a member, but at that point
-- the first insert is in a COMMITTED transaction — and PostgREST
-- can still race or evaluate policies in unexpected ways.
--
-- These SECURITY DEFINER functions run entirely inside the DB,
-- skipping the per-row RLS checks on intermediate state while
-- still enforcing auth (auth.uid() must be non-null).
-- ============================================================

-- ── DM conversation ──────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_dm_conversation(
  p_conv_id    UUID,
  p_other_id   UUID
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.conversations (id, type, name, created_by)
  VALUES (p_conv_id, 'direct', NULL, auth.uid())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES (p_conv_id, auth.uid())
  ON CONFLICT (conversation_id, user_id) DO NOTHING;

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES (p_conv_id, p_other_id)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_dm_conversation(UUID, UUID) TO authenticated;

-- ── Group conversation ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_group_conversation(
  p_conv_id    UUID,
  p_name       TEXT,
  p_member_ids UUID[]
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.conversations (id, type, name, created_by)
  VALUES (p_conv_id, 'group', p_name, auth.uid())
  ON CONFLICT (id) DO NOTHING;

  FOREACH v_id IN ARRAY p_member_ids
  LOOP
    INSERT INTO public.conversation_members (conversation_id, user_id)
    VALUES (p_conv_id, v_id)
    ON CONFLICT (conversation_id, user_id) DO NOTHING;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_group_conversation(UUID, TEXT, UUID[]) TO authenticated;
