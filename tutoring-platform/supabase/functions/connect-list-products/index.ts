/**
 * List Stripe Products Edge Function
 *
 * Returns all active platform-level products with their prices expanded.
 * Used by the public storefront to display items for sale.
 *
 * Only products that were created via this Connect integration are returned
 * (identified by having a `connected_account_id` in their metadata).
 *
 * This is a public endpoint — no authentication is required.
 *
 * REQUIRED SECRETS — set via: supabase secrets set KEY=value
 * ─────────────────────────────────────────────────────────────────────────────
 *   STRIPE_SECRET_KEY  — sk_live_... or sk_test_...
 *
 * Deploy: supabase functions deploy connect-list-products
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

    // ── 2. Create the Stripe client ──────────────────────────────────────────
    // This endpoint accepts POST with no body (or optionally GET).
    // No request body parsing needed.
    const stripeClient = new Stripe(stripeKey)

    // ── 3. List active products with their prices ────────────────────────────
    // `expand: ['data.default_price']` fetches the full Price object inline,
    // so the storefront has unit_amount and currency without extra API calls.
    // Only active products are shown — archived products are hidden.
    const result = await stripeClient.products.list({
      active: true,
      expand: ['data.default_price'],
      limit: 100, // adjust as needed; use pagination for larger catalogs
    })

    // ── 4. Filter to Connect products only ───────────────────────────────────
    // Products without a connected_account_id in metadata were not created by
    // this integration (e.g. pre-existing products) — exclude them from the storefront.
    const connectProducts = result.data.filter(
      (p: Stripe.Product) => p.metadata?.connected_account_id,
    )

    return new Response(
      JSON.stringify({ products: connectProducts }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    console.error('connect-list-products error:', err)
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
