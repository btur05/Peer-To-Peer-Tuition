import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { z } from "zod";

const reviewSchema = z.object({
  lesson_id: z.string().uuid(),
  tutor_id: z.string().uuid(),
  student_id: z.string().uuid(),
  parent_id: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().nullable().optional(),
});

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = reviewSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0].message },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Verify lesson is completed and reviewer is the parent
  const { data: lesson } = await supabase
    .from("lessons")
    .select("status, booked_by_parent_id, student_id")
    .eq("id", data.lesson_id)
    .single();

  if (!lesson || lesson.status !== "completed") {
    return NextResponse.json(
      { error: "Can only review completed lessons." },
      { status: 400 }
    );
  }

  if (lesson.booked_by_parent_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Check not already reviewed
  const { data: existing } = await supabase
    .from("reviews")
    .select("id")
    .eq("lesson_id", data.lesson_id)
    .eq("parent_id", user.id)
    .single();

  if (existing) {
    return NextResponse.json(
      { error: "You have already reviewed this lesson." },
      { status: 409 }
    );
  }

  const serviceClient = await createServiceClient();

  const { data: review, error } = await serviceClient
    .from("reviews")
    .insert({
      lesson_id: data.lesson_id,
      tutor_id: data.tutor_id,
      student_id: data.student_id,
      parent_id: user.id,
      rating: data.rating,
      comment: data.comment ?? null,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await serviceClient.from("admin_logs").insert({
    action: "review_posted",
    actor_id: user.id,
    target_id: data.tutor_id,
    metadata: { lesson_id: data.lesson_id, rating: data.rating },
  });

  return NextResponse.json({ data: review });
}
