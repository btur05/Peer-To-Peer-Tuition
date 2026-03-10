import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { createDailyRoom } from "@/lib/daily";
import { createPaymentIntent } from "@/lib/stripe";
import { canCancelLesson } from "@/lib/utils";
import { z } from "zod";

const bookingSchema = z.object({
  tutor_id: z.string().uuid(),
  student_id: z.string().uuid(),
  booked_by_parent_id: z.string().uuid().optional(),
  subject: z.string().min(1),
  scheduled_at: z.string().datetime(),
  duration_minutes: z.number().int().min(15).max(240),
  notes: z.string().optional(),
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
  const parsed = bookingSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0].message },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Validate 24-hour advance booking
  const scheduledAt = new Date(data.scheduled_at);
  const minAdvance = new Date();
  minAdvance.setHours(minAdvance.getHours() + 24);

  if (scheduledAt < minAdvance) {
    return NextResponse.json(
      { error: "Lessons must be booked at least 24 hours in advance." },
      { status: 400 }
    );
  }

  // Check tutor is approved
  const { data: tutorProfile } = await supabase
    .from("tutor_profiles")
    .select("*")
    .eq("user_id", data.tutor_id)
    .single();

  if (!tutorProfile || tutorProfile.status !== "approved") {
    return NextResponse.json(
      { error: "This tutor is not available for booking." },
      { status: 400 }
    );
  }

  // Check for overlapping bookings
  const endAt = new Date(scheduledAt.getTime() + data.duration_minutes * 60000);
  const { data: overlapping } = await supabase
    .from("lessons")
    .select("id")
    .eq("tutor_id", data.tutor_id)
    .in("status", ["pending", "confirmed"])
    .or(
      `and(scheduled_at.lte.${scheduledAt.toISOString()},scheduled_at.gte.${new Date(scheduledAt.getTime() - data.duration_minutes * 60000).toISOString()})`
    );

  if (overlapping && overlapping.length > 0) {
    return NextResponse.json(
      { error: "This time slot is already booked. Please choose another time." },
      { status: 409 }
    );
  }

  const serviceClient = await createServiceClient();

  // Create Daily.co video room
  let videoRoomUrl: string | undefined;
  let videoRoomName: string | undefined;

  try {
    const room = await createDailyRoom("", data.scheduled_at);
    videoRoomUrl = room.url;
    videoRoomName = room.name;
  } catch {
    // Non-critical — lesson can be created without a video room
  }

  // Create lesson
  const { data: lesson, error: lessonError } = await serviceClient
    .from("lessons")
    .insert({
      tutor_id: data.tutor_id,
      student_id: data.student_id,
      booked_by_parent_id: data.booked_by_parent_id ?? null,
      subject: data.subject,
      scheduled_at: data.scheduled_at,
      duration_minutes: data.duration_minutes,
      notes: data.notes ?? null,
      video_room_url: videoRoomUrl ?? null,
      video_room_name: videoRoomName ?? null,
      status: "pending",
    })
    .select()
    .single();

  if (lessonError || !lesson) {
    return NextResponse.json(
      { error: lessonError?.message ?? "Failed to create booking" },
      { status: 500 }
    );
  }

  // Create payment record
  const amountPence = Math.round(
    tutorProfile.hourly_rate * (data.duration_minutes / 60) * 100
  );

  const payerId = data.booked_by_parent_id ?? user.id;

  let clientSecret: string | undefined;

  if (tutorProfile.stripe_account_id && amountPence > 0) {
    try {
      const intent = await createPaymentIntent({
        amountPence,
        tutorStripeAccountId: tutorProfile.stripe_account_id,
        lessonId: lesson.id,
        payerId,
      });

      await serviceClient.from("payments").insert({
        lesson_id: lesson.id,
        payer_id: payerId,
        tutor_id: data.tutor_id,
        amount_pence: amountPence,
        platform_fee_pence: Math.round(amountPence * 0.1),
        stripe_payment_intent_id: intent.id,
        status: "pending",
      });

      clientSecret = intent.client_secret ?? undefined;
    } catch {
      // Payment setup failed — lesson is still created but needs manual payment
    }
  } else {
    // No Stripe yet — create pending payment record
    await serviceClient.from("payments").insert({
      lesson_id: lesson.id,
      payer_id: payerId,
      tutor_id: data.tutor_id,
      amount_pence: amountPence,
      platform_fee_pence: Math.round(amountPence * 0.1),
      status: "pending",
    });
  }

  // Log event
  await serviceClient.from("admin_logs").insert({
    action: "lesson_booked",
    actor_id: user.id,
    target_id: lesson.id,
    metadata: {
      tutor_id: data.tutor_id,
      student_id: data.student_id,
      subject: data.subject,
      scheduled_at: data.scheduled_at,
      amount_pence: amountPence,
    },
  });

  // Get or create chat room between tutor and student
  const { data: existingRoom } = await serviceClient
    .from("chat_rooms")
    .select("id")
    .eq("tutor_id", data.tutor_id)
    .eq("student_id", data.student_id)
    .single();

  if (!existingRoom) {
    await serviceClient.from("chat_rooms").insert({
      tutor_id: data.tutor_id,
      student_id: data.student_id,
    });
  }

  return NextResponse.json({
    data: {
      lesson,
      payment_intent_client_secret: clientSecret,
    },
  });
}

void canCancelLesson;
