import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canCancelLesson } from "@/lib/utils";
import { stripe } from "@/lib/stripe";

export async function POST(
  request: NextRequest,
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

  const { reason } = await request.json().catch(() => ({ reason: "" }));

  // Fetch lesson
  const { data: lesson } = await supabase
    .from("lessons")
    .select("*")
    .eq("id", id)
    .single();

  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  // Authorisation: tutor, student, or booking parent
  const isAuthorised =
    lesson.tutor_id === user.id ||
    lesson.student_id === user.id ||
    lesson.booked_by_parent_id === user.id;

  if (!isAuthorised) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!["pending", "confirmed"].includes(lesson.status)) {
    return NextResponse.json(
      { error: "This lesson cannot be cancelled." },
      { status: 400 }
    );
  }

  if (!canCancelLesson(lesson.scheduled_at)) {
    return NextResponse.json(
      { error: "Lessons must be cancelled at least 24 hours in advance." },
      { status: 400 }
    );
  }

  const serviceClient = await createServiceClient();

  await serviceClient
    .from("lessons")
    .update({
      status: "cancelled",
      cancellation_reason: reason || null,
      cancelled_at: new Date().toISOString(),
    })
    .eq("id", id);

  // Refund payment if paid
  const { data: payment } = await supabase
    .from("payments")
    .select("*")
    .eq("lesson_id", id)
    .single();

  if (payment?.status === "paid" && payment.stripe_charge_id) {
    try {
      await stripe.refunds.create({ charge: payment.stripe_charge_id });
      await serviceClient
        .from("payments")
        .update({ status: "refunded", refunded_at: new Date().toISOString() })
        .eq("id", payment.id);
    } catch {
      // Refund failed — log but don't fail the request
    }
  } else if (payment?.status === "pending" && payment.stripe_payment_intent_id) {
    try {
      await stripe.paymentIntents.cancel(payment.stripe_payment_intent_id);
    } catch {
      // Intent may already be expired
    }
  }

  await serviceClient.from("admin_logs").insert({
    action: "lesson_cancelled",
    actor_id: user.id,
    target_id: id,
    metadata: { reason, lesson_id: id },
  });

  return NextResponse.json({ data: { success: true } });
}
