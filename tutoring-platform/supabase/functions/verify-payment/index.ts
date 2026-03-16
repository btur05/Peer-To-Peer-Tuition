/**
 * Verify Stripe Payment & Create Bookings Edge Function
 *
 * Called from the /parent/booking-success page after Stripe redirects back.
 * Verifies the payment was successful, then creates bookings and marks slots booked.
 *
 * Required Supabase secrets:
 *   STRIPE_SECRET_KEY       — Stripe secret key
 *   SUPABASE_URL            — auto-provided by Supabase runtime
 *   SUPABASE_SERVICE_ROLE_KEY — auto-provided by Supabase runtime
 *
 * Deploy: supabase functions deploy verify-payment
 */

import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2?target=deno'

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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    if (!stripeKey) {
      return new Response(JSON.stringify({ error: 'Stripe not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const stripe = new Stripe(stripeKey, { apiVersion: '2024-06-20' })
    // Use service role to bypass RLS for booking creation
    const supabase = createClient(supabaseUrl, serviceKey)

    const { sessionId } = await req.json()

    if (!sessionId) {
      return new Response(JSON.stringify({ error: 'Missing sessionId' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Retrieve and verify the Stripe session
    const session = await stripe.checkout.sessions.retrieve(sessionId)

    if (session.payment_status !== 'paid') {
      return new Response(JSON.stringify({ error: 'Payment not completed', status: session.payment_status }), {
        status: 402,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { tutor_id, student_id, parent_id, slot_ids: slotIdsJson } = session.metadata ?? {}
    const slotIds: string[] = JSON.parse(slotIdsJson ?? '[]')

    if (!tutor_id || !student_id || !parent_id || slotIds.length === 0) {
      return new Response(JSON.stringify({ error: 'Invalid session metadata' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Idempotency: check if bookings already created for this session
    const { data: existing } = await supabase
      .from('bookings')
      .select('id')
      .eq('stripe_session_id', sessionId)
      .limit(1)

    if (existing && existing.length > 0) {
      return new Response(JSON.stringify({ success: true, alreadyCreated: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Create a booking for each slot
    const bookingInserts = slotIds.map((slotId) => ({
      tutor_id,
      student_id,
      booked_by_parent_id: parent_id,
      slot_id: slotId,
      status: 'pending',
      lesson_url: null,
      stripe_session_id: sessionId,
    }))

    const { error: bookingError } = await supabase.from('bookings').insert(bookingInserts)
    if (bookingError) {
      console.error('Booking insert error:', bookingError)
      return new Response(JSON.stringify({ error: 'Failed to create bookings' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Mark all slots as booked
    const { error: slotsError } = await supabase
      .from('availability_slots')
      .update({ is_booked: true })
      .in('id', slotIds)

    if (slotsError) {
      console.error('Slot update error:', slotsError)
    }

    return new Response(JSON.stringify({ success: true, bookingsCreated: slotIds.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('verify-payment error:', err)
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
