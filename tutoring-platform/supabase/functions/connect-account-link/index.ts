/**
 * Stripe Connect Account Link Edge Function
 *
 * Generates a fresh Account Link for an existing connected account.
 * Use this when:
 *   - The previous link expired (links are short-lived, ~5 minutes)
 *   - The user needs to resume a partially completed onboarding
 *   - Stripe calls the refresh_url because of an error
 *
 * REQUIRED SECRETS — set via: supabase secrets set KEY=value
 * ─────────────────────────────────────────────────────────────────────────────
 *   STRIPE_SECRET_KEY  — sk_live_... or sk_test_...
 *   APP_URL            — Your frontend origin, e.g. https://yourdomain.com
 *
 * Deploy: supabase functions deploy connect-account-link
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

    // PLACEHOLDER: supabase secrets set APP_URL=https://yourdomain.com
    const appUrl = Deno.env.get('APP_URL') ?? 'http://localhost:5173'

    // ── 2. Parse request body ────────────────────────────────────────────────
    const { accountId } = await req.json()

    if (!accountId) {
      return new Response(
        JSON.stringify({ error: 'accountId is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 3. Create the Stripe client ──────────────────────────────────────────
    // The SDK automatically sets the correct API version — do not pass apiVersion.
    const stripeClient = new Stripe(stripeKey)

    // ── 4. Create a fresh Account Link ──────────────────────────────────────
    // Each call creates a new, short-lived URL that the user must visit immediately.
    // The previous URL is invalidated (Account Links are single-use).
    const accountLink = await stripeClient.v2.core.accountLinks.create({
      account: accountId,
      use_case: {
        type: 'account_onboarding',
        account_onboarding: {
          configurations: ['recipient'],
          // refresh_url is called when the link expires or an error occurs
          refresh_url: `${appUrl}/tutor/connect?refresh=true`,
          // return_url is called when the user completes or skips onboarding
          return_url: `${appUrl}/tutor/connect?accountId=${accountId}`,
        },
      },
    })

    return new Response(
      JSON.stringify({ url: accountLink.url }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    console.error('connect-account-link error:', err)
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
