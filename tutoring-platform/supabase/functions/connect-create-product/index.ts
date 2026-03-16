/**
 * Create Stripe Product Edge Function
 *
 * Creates a product at the PLATFORM level (not on the connected account).
 * This means TutorConnect owns the product in Stripe, and the connected
 * account ID is stored in the product's metadata so we know which seller
 * to route funds to during checkout via a destination charge.
 *
 * The product is created with a default_price so customers can buy it
 * directly from the storefront without any extra price lookup.
 *
 * REQUIRED SECRETS — set via: supabase secrets set KEY=value
 * ─────────────────────────────────────────────────────────────────────────────
 *   STRIPE_SECRET_KEY  — sk_live_... or sk_test_...
 *
 * Deploy: supabase functions deploy connect-create-product
 *
 * REQUEST BODY:
 *   name               {string}  — Product display name
 *   description        {string}  — (optional) Product description
 *   priceInCents       {number}  — Price in the smallest currency unit (e.g. 1000 = $10.00)
 *   currency           {string}  — ISO 4217 currency code, e.g. 'usd' (default: 'usd')
 *   connectedAccountId {string}  — acct_... ID of the selling tutor
 *   tutorName          {string}  — Display name of the selling tutor (stored in metadata)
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

    // ── 2. Parse and validate the request body ───────────────────────────────
    const { name, description, priceInCents, currency, connectedAccountId, tutorName } =
      await req.json()

    if (!name || !priceInCents || !connectedAccountId) {
      return new Response(
        JSON.stringify({ error: 'name, priceInCents, and connectedAccountId are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    if (typeof priceInCents !== 'number' || priceInCents < 50) {
      return new Response(
        JSON.stringify({
          error: 'priceInCents must be a number ≥ 50 (Stripe minimum is 50 cents / $0.50)',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 3. Create the Stripe client ──────────────────────────────────────────
    // Products are created on the PLATFORM account — no `stripeAccount` header.
    // The SDK automatically sets the correct API version — do not pass apiVersion.
    const stripeClient = new Stripe(stripeKey)

    // ── 4. Create the product at the platform level ──────────────────────────
    // Key design decision: the product lives on the platform, not the connected account.
    // This lets us manage the product catalog centrally while routing payments to sellers.
    //
    // The `default_price_data` creates a Price object in the same API call,
    // which becomes the product's default price (used during checkout).
    const product = await stripeClient.products.create({
      name,
      description: description || undefined,
      // Create and attach a default price in one step
      default_price_data: {
        unit_amount: priceInCents,          // in the smallest currency unit (cents)
        currency: currency ?? 'usd',         // ISO 4217 currency code
      },
      // Metadata stores the routing information for checkout.
      // 'connected_account_id' is read by the checkout endpoint to set transfer_data.destination.
      // 'tutor_name' is displayed on the storefront so customers know who they're buying from.
      metadata: {
        connected_account_id: connectedAccountId,
        tutor_name: tutorName ?? '',
      },
    })

    return new Response(
      JSON.stringify({ product }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    console.error('connect-create-product error:', err)
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
