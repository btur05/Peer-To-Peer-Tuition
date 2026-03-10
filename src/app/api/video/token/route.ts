import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createMeetingToken } from "@/lib/daily";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { room_name, lesson_id } = await request.json();

  if (!room_name || !lesson_id) {
    return NextResponse.json({ error: "room_name and lesson_id required" }, { status: 400 });
  }

  // Verify user is a participant of this lesson
  const { data: lesson } = await supabase
    .from("lessons")
    .select("tutor_id, student_id, status")
    .eq("id", lesson_id)
    .single();

  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  const isParticipant =
    lesson.tutor_id === user.id || lesson.student_id === user.id;

  if (!isParticipant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (lesson.status !== "confirmed") {
    return NextResponse.json({ error: "Lesson is not confirmed" }, { status: 400 });
  }

  const isOwner = lesson.tutor_id === user.id;

  const { token } = await createMeetingToken(room_name, user.id, isOwner);

  return NextResponse.json({ token });
}
