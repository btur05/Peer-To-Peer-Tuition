-- ============================================================
-- Migration 010: ensure_group_chat_for_booking RPC
--
-- Creates a group conversation for a confirmed booking if one
-- doesn't already exist with the same tutor + student pair.
-- Idempotent: safe to call multiple times for the same booking.
-- Called by TutorBookings when a tutor accepts a booking.
-- ============================================================

CREATE OR REPLACE FUNCTION public.ensure_group_chat_for_booking(
  p_booking_id  UUID,
  p_student_id  UUID,
  p_tutor_id    UUID,
  p_parent_id   UUID DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv_id      UUID;
  v_student_name TEXT;
  v_tutor_name   TEXT;
  v_name         TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Check if a group conversation already exists with both tutor and student
  SELECT cm1.conversation_id INTO v_conv_id
  FROM public.conversation_members cm1
  JOIN public.conversation_members cm2
    ON cm1.conversation_id = cm2.conversation_id
  JOIN public.conversations c
    ON c.id = cm1.conversation_id
  WHERE cm1.user_id = p_tutor_id
    AND cm2.user_id = p_student_id
    AND c.type = 'group'
  LIMIT 1;

  IF v_conv_id IS NOT NULL THEN
    -- Ensure parent is also a member if provided
    IF p_parent_id IS NOT NULL THEN
      INSERT INTO public.conversation_members (conversation_id, user_id)
      VALUES (v_conv_id, p_parent_id)
      ON CONFLICT (conversation_id, user_id) DO NOTHING;
    END IF;
    RETURN v_conv_id;
  END IF;

  -- Build a friendly name from profiles
  SELECT full_name INTO v_student_name FROM public.profiles WHERE id = p_student_id;
  SELECT full_name INTO v_tutor_name   FROM public.profiles WHERE id = p_tutor_id;

  v_name := COALESCE(v_student_name, 'Student') || ' & ' || COALESCE(v_tutor_name, 'Tutor');

  v_conv_id := gen_random_uuid();

  INSERT INTO public.conversations (id, type, name, created_by)
  VALUES (v_conv_id, 'group', v_name, auth.uid())
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES (v_conv_id, p_tutor_id)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;

  INSERT INTO public.conversation_members (conversation_id, user_id)
  VALUES (v_conv_id, p_student_id)
  ON CONFLICT (conversation_id, user_id) DO NOTHING;

  IF p_parent_id IS NOT NULL THEN
    INSERT INTO public.conversation_members (conversation_id, user_id)
    VALUES (v_conv_id, p_parent_id)
    ON CONFLICT (conversation_id, user_id) DO NOTHING;
  END IF;

  RETURN v_conv_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.ensure_group_chat_for_booking(UUID, UUID, UUID, UUID) TO authenticated;
