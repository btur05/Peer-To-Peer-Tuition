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

  // Only the tutor can confirm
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

  if (lesson.status !== "pending") {
    return NextResponse.json(
      { error: "Only pending lessons can be confirmed." },
      { status: 400 }
    );
  }

  const serviceClient = await createServiceClient();

  await serviceClient
    .from("lessons")
    .update({ status: "confirmed" })
    .eq("id", id);

  return NextResponse.json({ data: { success: true } });
}
