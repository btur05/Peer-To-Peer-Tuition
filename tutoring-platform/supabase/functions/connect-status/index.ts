/**
 * Stripe Connect Account Status Edge Function
 *
 * Retrieves the current status of a connected account directly from the Stripe API.
 * Account status is ALWAYS fetched live — never stored in our database.
 * This ensures the UI reflects real-time compliance and capability state.
 *
 * Returns:
 *   - readyToReceivePayments: whether stripe_transfers capability is active
 *   - onboardingComplete: whether there are outstanding compliance requirements
 *   - requirementsStatus: the raw minimum_deadline status string from Stripe
 *
 * REQUIRED SECRETS — set via: supabase secrets set KEY=value
 * ─────────────────────────────────────────────────────────────────────────────
 *   STRIPE_SECRET_KEY  — sk_live_... or sk_test_...
 *
 * Deploy: supabase functions deploy connect-status
 */

import Stripe from 'https://esm.sh/stripe@20.4.1?target=deno'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // ── 1. Load secrets ───────────────────────────────────────────────────────
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
    if (!stripeKey) {
      // PLACEHOLDER: supabase secrets set STRIPE_SECRET_KEY=sk_test_...
      return new Response(
        JSON.stringify({
          error: 'STRIPE_SECRET_KEY is not configured. Set it with: supabase secrets set STRIPE_SECRET_KEY=sk_test_...',
        }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 2. Parse the account ID from the request body ────────────────────────
    const { accountId } = await req.json()

    if (!accountId) {
      return new Response(
        JSON.stringify({ error: 'accountId is required in the request body' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 3. Create the Stripe client ──────────────────────────────────────────
    // The SDK automatically sets the correct API version — do not pass apiVersion.
    const stripeClient = new Stripe(stripeKey)

    // ── 4. Retrieve the V2 account with required field expansions ────────────
    // We include two fields:
    //   'configuration.recipient' — gives us the stripe_transfers capability status
    //   'requirements'            — gives us the compliance requirements summary
    //
    // Status is fetched live on every call — no caching.
    const account = await stripeClient.v2.core.accounts.retrieve(accountId, {
      include: ['configuration.recipient', 'requirements'],
    })

    // ── 5. Derive human-readable status flags ────────────────────────────────
    // Cast to 'any' because the V2 SDK types are deeply nested and may not
    // be fully typed yet; the shape comes from the Stripe V2 accounts API docs.

    // readyToReceivePayments: true when stripe_transfers capability is 'active'.
    // Only active accounts can receive destination charge payouts.
    const readyToReceivePayments =
      (account as any)?.configuration?.recipient?.capabilities?.stripe_balance
        ?.stripe_transfers?.status === 'active'

    // requirementsStatus reflects the most urgent outstanding requirement.
    // Possible values: 'currently_due', 'past_due', or null (all clear).
    const requirementsStatus: string | null =
      (account as any).requirements?.summary?.minimum_deadline?.status ?? null

    // onboardingComplete: true when there are no currently-due or past-due items.
    // Note: an account can be "onboarding complete" but still not have active capabilities
    // if Stripe is reviewing documents, etc.
    const onboardingComplete =
      requirementsStatus !== 'currently_due' && requirementsStatus !== 'past_due'

    return new Response(
      JSON.stringify({
        accountId,
        displayName: (account as any).display_name ?? null,
        readyToReceivePayments,
        onboardingComplete,
        // 'none' means no outstanding requirements — all clear
        requirementsStatus: requirementsStatus ?? 'none',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    console.error('connect-status error:', err)
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
