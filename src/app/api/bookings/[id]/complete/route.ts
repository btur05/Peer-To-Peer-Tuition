import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const { data: lesson } = await supabase
    .from("lessons")
    .select("tutor_id, status")
    .eq("id", id)
    .single();

  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  if (lesson.tutor_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (lesson.status !== "confirmed") {
    return NextResponse.json(
      { error: "Only confirmed lessons can be marked complete." },
      { status: 400 }
    );
  }

  const serviceClient = await createServiceClient();

  await serviceClient
    .from("lessons")
    .update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", id);

  await serviceClient.from("admin_logs").insert({
    action: "lesson_completed",
    actor_id: user.id,
    target_id: id,
    metadata: { lesson_id: id },
  });

  return NextResponse.json({ data: { success: true } });
}
