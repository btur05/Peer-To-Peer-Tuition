/**
 * Stripe Connect Onboarding Edge Function
 *
 * Creates a Stripe Connect V2 account for a tutor, stores the account ID in
 * tutor_profiles, then generates an Account Link URL for the hosted onboarding flow.
 *
 * The platform (TutorConnect) is configured as responsible for fees and losses.
 * This means the platform collects the application fee and absorbs disputes.
 *
 * REQUIRED SECRETS — set via: supabase secrets set KEY=value
 * ─────────────────────────────────────────────────────────────────────────────
 *   STRIPE_SECRET_KEY         — sk_live_... or sk_test_...
 *                               Dashboard → Developers → API keys → Secret key
 *
 *   APP_URL                   — Your frontend origin, e.g. https://yourdomain.com
 *                               Used to build the return_url and refresh_url.
 *
 *   SUPABASE_URL              — Automatically injected by the Supabase runtime.
 *   SUPABASE_SERVICE_ROLE_KEY — Automatically injected by the Supabase runtime.
 *
 * Deploy: supabase functions deploy connect-onboard
 */

import Stripe from 'https://esm.sh/stripe@20.4.1?target=deno'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2?target=deno'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  // Handle CORS preflight — required for browser clients
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // ── 1. Load and validate required secrets ────────────────────────────────
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
    if (!stripeKey) {
      // PLACEHOLDER: Run → supabase secrets set STRIPE_SECRET_KEY=sk_test_...
      return new Response(
        JSON.stringify({
          error:
            'STRIPE_SECRET_KEY is not configured. Set it with: supabase secrets set STRIPE_SECRET_KEY=sk_test_...',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // PLACEHOLDER: Run → supabase secrets set APP_URL=https://yourdomain.com
    const appUrl = Deno.env.get('APP_URL') ?? 'http://localhost:5173'

    // These are automatically provided by the Supabase runtime — no need to set them.
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    // ── 2. Authenticate the calling user ─────────────────────────────────────
    // The caller must be a logged-in tutor. We extract their identity from the JWT.
    const authHeader = req.headers.get('authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header — user must be signed in' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const token = authHeader.replace('Bearer ', '')

    // Use service role to call getUser so we don't need a separate auth client
    const supabase = createClient(supabaseUrl, serviceKey)
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token)

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid or expired token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 3. Parse request body ────────────────────────────────────────────────
    const { displayName, email } = await req.json()

    if (!displayName || !email) {
      return new Response(
        JSON.stringify({ error: 'displayName and email are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 4. Create the Stripe client ──────────────────────────────────────────
    // The SDK automatically sets the correct API version — do not pass apiVersion.
    // Use `stripeClient` as the variable name per Stripe Connect conventions.
    const stripeClient = new Stripe(stripeKey)

    // ── 5. Check if this tutor already has a Stripe Connect account ──────────
    // If they do, skip creation and jump straight to generating a new Account Link.
    // The service role bypasses Row Level Security on tutor_profiles.
    const { data: tutorProfile } = await supabase
      .from('tutor_profiles')
      .select('stripe_account_id')
      .eq('user_id', user.id)
      .single()

    let accountId: string

    if (tutorProfile?.stripe_account_id) {
      // Account already exists — just generate a fresh link for them to continue
      accountId = tutorProfile.stripe_account_id
    } else {
      // ── 6. Create a V2 Connect account ──────────────────────────────────────
      // Using the V2 accounts API with the platform responsible for fees/losses.
      // IMPORTANT: Do NOT pass a top-level `type` field — V2 accounts use
      // capabilities (via configuration) instead of the old type system.
      const account = await stripeClient.v2.core.accounts.create({
        // Displayed on the Stripe Dashboard and in payment receipts
        display_name: displayName,
        contact_email: email,
        identity: {
          // Country must match where the seller operates; adjust as needed
          country: 'us',
        },
        // 'express' gives the connected account a Stripe-hosted dashboard
        // for viewing payouts, disputes, etc. without building your own UI.
        dashboard: 'express',
        defaults: {
          responsibilities: {
            // 'application' = the platform collects fees, not the connected account.
            fees_collector: 'application',
            // 'application' = the platform absorbs losses (disputes, refunds, fraud).
            losses_collector: 'application',
          },
        },
        configuration: {
          recipient: {
            capabilities: {
              stripe_balance: {
                stripe_transfers: {
                  // Request the ability to transfer funds into this account's balance.
                  // The capability starts 'pending' and becomes 'active' after onboarding.
                  requested: true,
                },
              },
            },
          },
        },
      })

      accountId = account.id

      // ── 7. Persist the account ID in our database ───────────────────────────
      // Store the mapping: TutorConnect user → Stripe connected account.
      // The service role key bypasses RLS so this update always succeeds.
      const { error: updateError } = await supabase
        .from('tutor_profiles')
        .update({ stripe_account_id: accountId })
        .eq('user_id', user.id)

      if (updateError) {
        // Non-fatal in the sense that the Stripe account was created, but we
        // couldn't save the ID. Log prominently so you can reconcile manually.
        console.error('CRITICAL: Failed to persist stripe_account_id:', updateError)
        console.error('Account ID to store manually:', accountId, 'for user:', user.id)
      }
    }

    // ── 8. Generate an Account Link for the Stripe-hosted onboarding flow ────
    // Account Links are single-use and expire after a few minutes.
    // The user is redirected here to complete Stripe's KYC/onboarding steps.
    const accountLink = await stripeClient.v2.core.accountLinks.create({
      account: accountId,
      use_case: {
        type: 'account_onboarding',
        account_onboarding: {
          // Must match the configuration we requested on the account above
          configurations: ['recipient'],
          // Stripe calls refresh_url if the link expires or there's an error
          refresh_url: `${appUrl}/tutor/connect?refresh=true`,
          // Stripe calls return_url when the user finishes (or skips) onboarding
          return_url: `${appUrl}/tutor/connect?accountId=${accountId}`,
        },
      },
    })

    return new Response(
      JSON.stringify({ url: accountLink.url, accountId }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    console.error('connect-onboard error:', err)
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
