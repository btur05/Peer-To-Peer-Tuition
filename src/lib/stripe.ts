import Stripe from "stripe";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-06-20",
  typescript: true,
});

export const PLATFORM_FEE_PERCENT = 10; // 10% platform fee

export function calculatePlatformFee(amountPence: number): number {
  return Math.round(amountPence * (PLATFORM_FEE_PERCENT / 100));
}

export async function createPaymentIntent({
  amountPence,
  tutorStripeAccountId,
  lessonId,
  payerId,
}: {
  amountPence: number;
  tutorStripeAccountId: string;
  lessonId: string;
  payerId: string;
}) {
  const platformFee = calculatePlatformFee(amountPence);

  return stripe.paymentIntents.create({
    amount: amountPence,
    currency: "gbp",
    application_fee_amount: platformFee,
    transfer_data: {
      destination: tutorStripeAccountId,
    },
    metadata: {
      lesson_id: lessonId,
      payer_id: payerId,
    },
  });
}

export async function createConnectAccountLink(accountId: string, returnUrl: string) {
  return stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${returnUrl}/tutor/profile?stripe=refresh`,
    return_url: `${returnUrl}/tutor/profile?stripe=success`,
    type: "account_onboarding",
  });
}

export async function createConnectAccount(email: string) {
  return stripe.accounts.create({
    type: "express",
    email,
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
  });
}
