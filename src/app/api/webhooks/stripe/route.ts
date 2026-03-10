import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { createServiceClient } from "@/lib/supabase/server";
import Stripe from "stripe";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "No signature" }, { status: 400 });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Webhook error: ${(err as Error).message}` },
      { status: 400 }
    );
  }

  const serviceClient = await createServiceClient();

  switch (event.type) {
    case "payment_intent.succeeded": {
      const intent = event.data.object as Stripe.PaymentIntent;
      const lessonId = intent.metadata.lesson_id;
      const payerId = intent.metadata.payer_id;

      if (lessonId) {
        await serviceClient
          .from("payments")
          .update({
            status: "paid",
            stripe_charge_id: intent.latest_charge as string,
            paid_at: new Date().toISOString(),
          })
          .eq("stripe_payment_intent_id", intent.id);

        // Auto-confirm lesson on payment
        const { data: lesson } = await serviceClient
          .from("lessons")
          .select("tutor_id")
          .eq("id", lessonId)
          .single();

        if (lesson) {
          await serviceClient
            .from("lessons")
            .update({ status: "confirmed" })
            .eq("id", lessonId)
            .eq("status", "pending");

          await serviceClient.from("admin_logs").insert({
            action: "payment_received",
            actor_id: payerId ?? lesson.tutor_id,
            target_id: lessonId,
            metadata: {
              amount: intent.amount,
              lesson_id: lessonId,
              stripe_intent_id: intent.id,
            },
          });
        }
      }
      break;
    }

    case "payment_intent.payment_failed": {
      const intent = event.data.object as Stripe.PaymentIntent;
      await serviceClient
        .from("payments")
        .update({ status: "failed" })
        .eq("stripe_payment_intent_id", intent.id);
      break;
    }

    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      await serviceClient
        .from("payments")
        .update({ status: "refunded", refunded_at: new Date().toISOString() })
        .eq("stripe_charge_id", charge.id);

      await serviceClient.from("admin_logs").insert({
        action: "payment_refunded",
        actor_id: charge.metadata?.payer_id ?? "system",
        target_id: charge.metadata?.lesson_id ?? null,
        metadata: {
          charge_id: charge.id,
          amount_refunded: charge.amount_refunded,
        },
      });
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}

// Stripe webhooks need the raw body
export const config = {
  api: {
    bodyParser: false,
  },
};
