/**
 * Stripe Checkout Session Edge Function
 *
 * Required Supabase secrets (set via: supabase secrets set KEY=value):
 *   STRIPE_SECRET_KEY   — from Stripe Dashboard → Developers → API keys
 *   APP_URL             — your frontend URL, e.g. https://yourdomain.com or http://localhost:5173
 *
 * Deploy: supabase functions deploy create-checkout-session
 */

import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
    const appUrl = Deno.env.get('APP_URL') ?? 'http://localhost:5173'

    if (!stripeKey) {
      return new Response(JSON.stringify({ error: 'Stripe not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const stripe = new Stripe(stripeKey, { apiVersion: '2024-06-20' })

    const {
      tutorId,
      tutorName,
      studentId,
      parentId,
      slotIds,         // string[]
      totalAmountGBP,  // number (e.g. 50.00)
      lessonSummary,   // e.g. "3 lessons with Jane Smith"
    } = await req.json()

    if (!tutorId || !studentId || !parentId || !slotIds?.length || !totalAmountGBP) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'gbp',
            product_data: {
              name: lessonSummary ?? `Lessons with ${tutorName}`,
              description: `Tutoring session(s) via TutorConnect`,
            },
            unit_amount: Math.round(totalAmountGBP * 100), // pence
          },
          quantity: 1,
        },
      ],
      metadata: {
        tutor_id: tutorId,
        student_id: studentId,
        parent_id: parentId,
        slot_ids: JSON.stringify(slotIds), // stringify array for metadata
      },
      success_url: `${appUrl}/parent/booking-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/parent/book`,
    })

    return new Response(JSON.stringify({ url: session.url, sessionId: session.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('create-checkout-session error:', err)
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
