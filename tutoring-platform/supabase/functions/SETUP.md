# Edge Functions Setup Guide

## Prerequisites
- [Supabase CLI](https://supabase.com/docs/guides/cli) installed
- Logged in: `supabase login`
- Linked to your project: `supabase link --project-ref YOUR_PROJECT_REF`

---

## 1. Stripe Payments

### Get your keys
1. Go to [Stripe Dashboard](https://dashboard.stripe.com) → Developers → API Keys
2. Copy your **Secret key** (starts with `sk_live_` or `sk_test_` for testing)

### Set secrets
```bash
supabase secrets set STRIPE_SECRET_KEY=sk_test_YOUR_KEY_HERE
supabase secrets set APP_URL=https://your-frontend-domain.com
```

### Deploy functions
```bash
supabase functions deploy create-checkout-session
supabase functions deploy verify-payment
```

---

## 2. Run DB Migrations
Run these in the Supabase SQL editor in order:
1. `001_initial_schema.sql`
2. `002_link_requests.sql`
3. `003_stripe_session.sql`
4. `004_recording.sql`

---

## Video Lessons
Tutors provide a Microsoft Teams, Zoom, or Google Meet link when they accept a booking.
The link is automatically sent to the student as a chat message, and is also stored on the booking record.
No third-party video SDK is required.

---

## Testing Stripe locally
```bash
# Start local Supabase
supabase start

# Serve functions locally
supabase functions serve --env-file .env.local

# In .env.local:
# STRIPE_SECRET_KEY=sk_test_...
# APP_URL=http://localhost:5173
```

Use Stripe test cards: `4242 4242 4242 4242` (any future date, any CVC).
