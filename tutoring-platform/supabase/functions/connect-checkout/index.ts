/**
 * Stripe Connect Checkout Edge Function
 *
 * Creates a Stripe Checkout Session using a Destination Charge.
 *
 * HOW DESTINATION CHARGES WORK:
 * ──────────────────────────────
 * 1. The customer is charged by the platform (TutorConnect).
 * 2. The full amount flows into the platform's Stripe balance.
 * 3. Stripe automatically transfers (balance - application_fee) to the connected account.
 * 4. The platform keeps the application_fee_amount as revenue.
 *
 * This approach means:
 *   - The customer sees "TutorConnect" on their bank statement (not the tutor's name).
 *   - The platform handles disputes and refunds.
 *   - The tutor receives funds in their Stripe balance.
 *
 * This is a public endpoint — no authentication required.
 *
 * REQUIRED SECRETS — set via: supabase secrets set KEY=value
 * ─────────────────────────────────────────────────────────────────────────────
 *   STRIPE_SECRET_KEY  — sk_live_... or sk_test_...
 *   APP_URL            — Your frontend origin, e.g. https://yourdomain.com
 *
 * Deploy: supabase functions deploy connect-checkout
 *
 * REQUEST BODY:
 *   productId  {string}  — The Stripe product ID (prod_...) to purchase
 */

import Stripe from 'https://esm.sh/stripe@20.4.1?target=deno'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Platform fee: 10% of the transaction.
// PLACEHOLDER: Adjust this to match your business model.
// For example: 0.05 = 5%, 0.15 = 15%
const PLATFORM_FEE_PERCENT = 0.10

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

    // ── 2. Parse the request ─────────────────────────────────────────────────
    const { productId } = await req.json()

    if (!productId) {
      return new Response(
        JSON.stringify({ error: 'productId is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 3. Create the Stripe client ──────────────────────────────────────────
    // Requests are made on behalf of the platform — no connected account header.
    // The SDK automatically sets the correct API version — do not pass apiVersion.
    const stripeClient = new Stripe(stripeKey)

    // ── 4. Retrieve the product and expand its price ─────────────────────────
    // We do this server-side so the price cannot be tampered with by the client.
    // Expanding 'default_price' gives us unit_amount and currency in a single call.
    const product = await stripeClient.products.retrieve(productId, {
      expand: ['default_price'],
    })

    if (!product.active) {
      return new Response(
        JSON.stringify({ error: 'This product is no longer available' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 5. Extract the connected account ID from product metadata ─────────────
    // This was stored in the metadata when the product was created (connect-create-product).
    // It tells us where to route the funds for this purchase.
    const connectedAccountId = product.metadata?.connected_account_id
    if (!connectedAccountId) {
      return new Response(
        JSON.stringify({ error: 'Product is not linked to a Stripe Connect account' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 6. Extract pricing details ───────────────────────────────────────────
    // The price was set when the product was created and is now the default_price.
    const price = product.default_price as Stripe.Price
    if (!price || !price.unit_amount || !price.currency) {
      return new Response(
        JSON.stringify({ error: 'Product has no valid default price configured' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // ── 7. Calculate the platform application fee ────────────────────────────
    // application_fee_amount is the portion the platform keeps (in cents).
    // Must be ≥ 1 cent and less than the total charge amount.
    // The connected account receives: unit_amount - application_fee_amount
    const applicationFeeAmount = Math.round(price.unit_amount * PLATFORM_FEE_PERCENT)

    // ── 8. Create the Checkout Session ──────────────────────────────────────
    // Using Stripe-hosted Checkout (mode: 'payment') for simplicity.
    // The customer is redirected to a Stripe-hosted payment page and returns
    // to our success_url after completing the purchase.
    const session = await stripeClient.checkout.sessions.create({
      line_items: [
        {
          // price_data is used here to keep the price authoritative on our server.
          // We reconstruct it from the stored product price rather than passing
          // the price ID directly, so the storefront UI price always matches.
          price_data: {
            currency: price.currency,
            product_data: {
              name: product.name,
              description: product.description ?? undefined,
            },
            unit_amount: price.unit_amount,
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        // The platform earns this amount (in the smallest currency unit).
        application_fee_amount: applicationFeeAmount,
        transfer_data: {
          // Funds (minus the application fee) are transferred to this connected account.
          destination: connectedAccountId,
        },
      },
      // Hosted Checkout — customer is redirected to a Stripe-managed payment page
      mode: 'payment',
      // {CHECKOUT_SESSION_ID} is replaced by Stripe with the actual session ID.
      // We use it on the success page to confirm the payment.
      success_url: `${appUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/storefront`,
    })

    return new Response(
      JSON.stringify({ url: session.url }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    console.error('connect-checkout error:', err)
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
