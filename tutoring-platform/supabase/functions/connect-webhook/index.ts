/**
 * Stripe Connect Webhook Edge Function (V2 Thin Events)
 *
 * Listens for changes to connected account requirements and capabilities.
 * Account requirements can change due to financial regulation updates from
 * card networks and regulators — this webhook lets you respond in real time.
 *
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  SETUP — STRIPE DASHBOARD                                               ║
 * ║                                                                          ║
 * ║  1. Dashboard → Developers → Webhooks → + Add destination               ║
 * ║  2. Events from: "Connected accounts"                                    ║
 * ║  3. Show advanced options → Payload style: "Thin"  ← IMPORTANT          ║
 * ║  4. Add events:                                                          ║
 * ║       v2.core.account[requirements].updated                              ║
 * ║       v2.core.account[.recipient].capability_status_updated             ║
 * ║  5. Endpoint URL: https://<project>.supabase.co/functions/v1/connect-webhook ║
 * ║  6. Copy the signing secret → set it as STRIPE_WEBHOOK_SECRET           ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * SETUP — LOCAL DEVELOPMENT (Stripe CLI)
 * ─────────────────────────────────────────────────────────────────────────────
 *   stripe listen \
 *     --thin-events 'v2.core.account[requirements].updated,v2.core.account[.recipient].capability_status_updated' \
 *     --forward-thin-to http://localhost:54321/functions/v1/connect-webhook
 *
 *   The CLI will print a webhook signing secret (whsec_...) — use it for local testing.
 *
 * REQUIRED SECRETS — set via: supabase secrets set KEY=value
 * ─────────────────────────────────────────────────────────────────────────────
 *   STRIPE_SECRET_KEY      — sk_live_... or sk_test_...
 *   STRIPE_WEBHOOK_SECRET  — whsec_... (from Dashboard or Stripe CLI output)
 *                            supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
 *
 * Deploy: supabase functions deploy connect-webhook
 */

import Stripe from 'https://esm.sh/stripe@20.4.1?target=deno'

Deno.serve(async (req) => {
  // Note: no CORS headers here — this endpoint is called by Stripe's servers,
  // not from a browser, so CORS preflight handling is not needed.

  try {
    // ── 1. Load secrets ───────────────────────────────────────────────────────
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
    if (!stripeKey) {
      // PLACEHOLDER: supabase secrets set STRIPE_SECRET_KEY=sk_test_...
      console.error('STRIPE_SECRET_KEY is not configured')
      return new Response('Server configuration error: missing STRIPE_SECRET_KEY', {
        status: 500,
      })
    }

    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
    if (!webhookSecret) {
      // PLACEHOLDER: supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
      // For local dev: run `stripe listen` and copy the printed whsec_ value.
      // For production: copy the signing secret from Dashboard → Webhooks → your endpoint.
      console.error('STRIPE_WEBHOOK_SECRET is not configured')
      return new Response('Server configuration error: missing STRIPE_WEBHOOK_SECRET', {
        status: 500,
      })
    }

    // ── 2. Read the raw request body ─────────────────────────────────────────
    // IMPORTANT: Read the body as raw text BEFORE any parsing.
    // Webhook signature verification requires the exact bytes that Stripe sent.
    // If you parse the body as JSON first and re-serialize it, the signature check will fail.
    const body = await req.text()
    const sig = req.headers.get('stripe-signature')

    if (!sig) {
      console.error('Missing stripe-signature header — is this really from Stripe?')
      return new Response('Missing stripe-signature header', { status: 400 })
    }

    // ── 3. Create the Stripe client ──────────────────────────────────────────
    const stripeClient = new Stripe(stripeKey)

    // ── 4. Parse and verify the thin event ──────────────────────────────────
    // parseThinEvent:
    //   - Verifies the webhook signature using the signing secret
    //   - Returns a lightweight ThinEvent with only `id` and `type` (no payload data)
    //   - Throws if the signature is invalid or the timestamp is too old
    //
    // V2 thin events do NOT include the full event payload in the webhook body.
    // This is by design — it prevents replay attacks and keeps webhooks lightweight.
    let thinEvent: Stripe.ThinEvent
    try {
      thinEvent = stripeClient.parseThinEvent(body, sig, webhookSecret)
    } catch (err) {
      console.error('Webhook signature verification failed:', err)
      return new Response('Invalid webhook signature', { status: 400 })
    }

    console.log(`Received thin event: type=${thinEvent.type} id=${thinEvent.id}`)

    // ── 5. Retrieve the full event from Stripe ───────────────────────────────
    // Since thin events only contain the ID, we must fetch the full event data
    // separately. This is the standard V2 pattern — always fetch, never trust
    // the webhook payload alone.
    const event = await stripeClient.v2.core.events.retrieve(thinEvent.id)

    // ── 6. Route to the appropriate event handler ────────────────────────────
    switch (event.type) {

      // ── Requirements Updated ───────────────────────────────────────────────
      // Fired when Stripe adds or removes compliance requirements on the account.
      // Common triggers: new regulations, updated KYC rules, document expiry.
      case 'v2.core.account[requirements].updated': {
        const accountId = (event as any).related_object?.id
        const updatedRequirements = (event as any).data?.requirements

        console.log(`Requirements updated for account: ${accountId}`)
        console.log('Updated requirements:', JSON.stringify(updatedRequirements, null, 2))

        // TODO: Notify the tutor that they have new requirements to complete.
        //
        // Example implementation:
        //   const supabase = createClient(supabaseUrl, serviceKey)
        //   const { data: tutor } = await supabase
        //     .from('tutor_profiles')
        //     .select('user_id, profiles(full_name)')
        //     .eq('stripe_account_id', accountId)
        //     .single()
        //
        //   if (tutor) {
        //     await sendEmail({
        //       to: tutor.profiles.email,
        //       subject: 'Action required: Complete your payment account setup',
        //       body: `Please log in to TutorConnect and complete your payment account setup.`,
        //     })
        //   }
        //
        // Or store a notification in your DB for the tutor to see on next login.

        break
      }

      // ── Capability Status Updated ─────────────────────────────────────────
      // Fired when the status of a capability changes (e.g. 'pending' → 'active').
      // Use this to update your app when a tutor becomes able to receive payments.
      case 'v2.core.account[.recipient].capability_status_updated': {
        const accountId = (event as any).related_object?.id
        const capabilityStatus = (event as any).data?.capability_status

        console.log(`Capability status updated for account ${accountId}: ${capabilityStatus}`)

        // TODO: Update your app state based on the new capability status.
        //
        // If capabilityStatus === 'active': the tutor can now receive payments.
        //   - Enable listing their products on the storefront
        //   - Send a congratulations notification
        //
        // If capabilityStatus === 'inactive': the tutor can no longer receive payments.
        //   - Pause their products on the storefront
        //   - Notify them to check their account requirements
        //
        // Example:
        //   const isActive = capabilityStatus === 'active'
        //   await supabase
        //     .from('tutor_profiles')
        //     .update({ stripe_transfers_active: isActive })
        //     .eq('stripe_account_id', accountId)

        break
      }

      default:
        // Log unhandled event types so you can add handlers as needed
        console.log(`Unhandled V2 event type: ${event.type}`)
    }

    // ── 7. Acknowledge receipt ───────────────────────────────────────────────
    // Always return 2xx to Stripe. If you return 4xx/5xx, Stripe will retry
    // the webhook up to 3 days. Return 200 even for unhandled event types.
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    // Unexpected errors — log and return 500 so Stripe will retry
    console.error('connect-webhook unhandled error:', err)
    return new Response(String(err), { status: 500 })
  }
})
