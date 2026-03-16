/**
 * TutorConnect — Stripe Connect Onboarding Page
 *
 * Allows tutors to connect their Stripe account to receive payments from the platform.
 * The platform uses Stripe Connect so TutorConnect can collect an application fee on
 * each transaction while transferring the remainder to the tutor.
 *
 * Flow:
 *   1. Tutor visits this page for the first time → fill in display name + email
 *   2. Submit → platform creates a V2 Connect account and redirects to Stripe onboarding
 *   3. Tutor completes Stripe's hosted KYC flow and lands back here (return_url)
 *   4. Page fetches live account status from the connect-status edge function
 *   5. If requirements are still due → show "Continue Onboarding" button
 *   6. If fully active → show success state
 */

import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle, AlertCircle, CreditCard, ArrowRight, RefreshCw, Loader2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/authStore'

// ── Types ─────────────────────────────────────────────────────────────────────

interface ConnectStatus {
  accountId: string
  displayName: string | null
  readyToReceivePayments: boolean
  onboardingComplete: boolean
  requirementsStatus: string
}

// ── Component ────────────────────────────────────────────────────────────────

export default function TutorConnect() {
  const { user, profile } = useAuthStore()
  const [searchParams] = useSearchParams()

  // The tutor's Stripe connected account ID (acct_...) stored in tutor_profiles
  const [stripeAccountId, setStripeAccountId] = useState<string | null>(null)
  // Live status fetched directly from Stripe — never from the database
  const [status, setStatus] = useState<ConnectStatus | null>(null)
  // Whether we're loading the initial account info from Supabase
  const [loading, setLoading] = useState(true)
  // Whether we're redirecting the user to Stripe (waiting for the account link URL)
  const [redirecting, setRedirecting] = useState(false)
  // Any error to display to the user
  const [error, setError] = useState<string | null>(null)

  // Form state for the initial onboarding setup
  const [displayName, setDisplayName] = useState(profile?.full_name ?? '')
  const [email, setEmail] = useState('')

  // ── Load existing account info ─────────────────────────────────────────────

  useEffect(() => {
    if (!user) return

    // Check if this tutor already has a Stripe account linked in our database
    supabase
      .from('tutor_profiles')
      .select('stripe_account_id')
      .eq('user_id', user.id)
      .single()
      .then(({ data }) => {
        const accountId = data?.stripe_account_id ?? null
        setStripeAccountId(accountId)

        if (accountId) {
          // Account exists — fetch its live status from Stripe
          fetchStatus(accountId)
        } else {
          setLoading(false)
        }
      })
  }, [user])

  // ── Handle return from Stripe onboarding ──────────────────────────────────

  useEffect(() => {
    // When Stripe redirects back, the return_url includes ?accountId=acct_...
    const accountIdFromUrl = searchParams.get('accountId')
    if (accountIdFromUrl && accountIdFromUrl !== stripeAccountId) {
      setStripeAccountId(accountIdFromUrl)
      fetchStatus(accountIdFromUrl)
    }

    // If the link expired, Stripe calls the refresh_url with ?refresh=true
    // In that case the user needs to generate a new account link
    if (searchParams.get('refresh') === 'true' && stripeAccountId) {
      handleContinueOnboarding()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // ── Fetch live account status from Stripe ─────────────────────────────────

  const fetchStatus = async (accountId: string) => {
    setLoading(true)
    setError(null)
    try {
      // Calls the connect-status edge function which hits the Stripe V2 accounts API.
      // Status is always fetched live — we never store it in our database.
      const { data, error: fnError } = await supabase.functions.invoke('connect-status', {
        body: { accountId },
      })
      if (fnError) throw new Error(fnError.message)
      setStatus(data as ConnectStatus)
    } catch (err) {
      setError(`Failed to load account status: ${String(err)}`)
    } finally {
      setLoading(false)
    }
  }

  // ── Start onboarding (first time) ─────────────────────────────────────────

  const handleStartOnboarding = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!displayName.trim() || !email.trim()) return

    setRedirecting(true)
    setError(null)

    try {
      // Creates a V2 Connect account, stores the ID in tutor_profiles,
      // and returns a single-use Account Link URL for Stripe's hosted onboarding.
      const { data, error: fnError } = await supabase.functions.invoke('connect-onboard', {
        body: { displayName: displayName.trim(), email: email.trim() },
      })
      if (fnError) throw new Error(fnError.message)
      if (!data?.url) throw new Error('No onboarding URL returned')

      // Redirect to Stripe's hosted onboarding flow.
      // Stripe will redirect back to return_url when the user finishes.
      window.location.href = data.url
    } catch (err) {
      setError(`Failed to start onboarding: ${String(err)}`)
      setRedirecting(false)
    }
  }

  // ── Continue/resume onboarding ────────────────────────────────────────────

  const handleContinueOnboarding = async () => {
    if (!stripeAccountId) return

    setRedirecting(true)
    setError(null)

    try {
      // Generates a fresh Account Link for the existing account.
      // Previous links expire after a few minutes, so we always create a new one.
      const { data, error: fnError } = await supabase.functions.invoke(
        'connect-account-link',
        { body: { accountId: stripeAccountId } },
      )
      if (fnError) throw new Error(fnError.message)
      if (!data?.url) throw new Error('No account link URL returned')

      window.location.href = data.url
    } catch (err) {
      setError(`Failed to generate onboarding link: ${String(err)}`)
      setRedirecting(false)
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      {/* Page header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600">
            <CreditCard className="h-5 w-5 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Payment Account</h1>
        </div>
        <p className="text-gray-500 text-sm">
          Connect your Stripe account to receive payments from students and parents through
          TutorConnect.
        </p>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
          <AlertCircle className="h-5 w-5 text-red-500 mt-0.5 shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* ── Loading state ──────────────────────────────────────────────────── */}
      {loading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <span className="ml-3 text-gray-500">Loading account status…</span>
        </div>
      )}

      {/* ── No account yet: setup form ─────────────────────────────────────── */}
      {!loading && !stripeAccountId && (
        <div className="rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Get started with payments</h2>
          <p className="text-sm text-gray-500 mb-6">
            We'll create a Stripe Express account for you. You'll be guided through a quick
            identity verification step hosted by Stripe.
          </p>

          <form onSubmit={handleStartOnboarding} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Display name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your full name or business name"
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <p className="mt-1 text-xs text-gray-400">
                Shown on your Stripe Express dashboard and on payment receipts.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Contact email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <p className="mt-1 text-xs text-gray-400">
                Stripe uses this to contact you about your account and payouts.
              </p>
            </div>

            {/* Platform fee notice */}
            <div className="rounded-lg bg-blue-50 border border-blue-100 p-4">
              <p className="text-xs text-blue-700">
                <strong>Platform fee:</strong> TutorConnect retains 10% of each transaction as a
                platform fee. You receive the remaining 90% in your Stripe balance.
              </p>
            </div>

            <button
              type="submit"
              disabled={redirecting || !displayName.trim() || !email.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {redirecting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Redirecting to Stripe…
                </>
              ) : (
                <>
                  Onboard to collect payments
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* ── Account exists: show status ────────────────────────────────────── */}
      {!loading && stripeAccountId && status && (
        <div className="space-y-4">
          {/* ── Fully active ──────────────────────────────────────────────── */}
          {status.readyToReceivePayments && (
            <div className="rounded-xl border border-green-200 bg-green-50 p-6">
              <div className="flex items-start gap-4">
                <CheckCircle className="h-6 w-6 text-green-600 mt-0.5 shrink-0" />
                <div>
                  <h2 className="text-base font-semibold text-green-900">
                    Active — Ready to receive payments
                  </h2>
                  <p className="text-sm text-green-700 mt-1">
                    Your Stripe account is fully verified. You will automatically receive payouts
                    when customers purchase products linked to your account.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── Onboarding complete but not yet active (Stripe reviewing) ─── */}
          {!status.readyToReceivePayments && status.onboardingComplete && (
            <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-6">
              <div className="flex items-start gap-4">
                <Loader2 className="h-6 w-6 text-yellow-600 mt-0.5 shrink-0 animate-spin" />
                <div>
                  <h2 className="text-base font-semibold text-yellow-900">
                    Under review
                  </h2>
                  <p className="text-sm text-yellow-700 mt-1">
                    You've completed onboarding. Stripe is reviewing your information and
                    will activate your account shortly. This usually takes a few minutes to a
                    few business days.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── Requirements still due: continue onboarding ───────────────── */}
          {!status.onboardingComplete && (
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-6">
              <div className="flex items-start gap-4">
                <AlertCircle className="h-6 w-6 text-orange-500 mt-0.5 shrink-0" />
                <div className="flex-1">
                  <h2 className="text-base font-semibold text-orange-900">
                    Action required
                  </h2>
                  <p className="text-sm text-orange-700 mt-1 mb-4">
                    Your account has outstanding requirements
                    {status.requirementsStatus === 'past_due' && ' that are past due'}. Please
                    complete the Stripe onboarding flow to start receiving payments.
                  </p>
                  <button
                    onClick={handleContinueOnboarding}
                    disabled={redirecting}
                    className="flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60 transition-colors"
                  >
                    {redirecting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Redirecting…
                      </>
                    ) : (
                      <>
                        Continue onboarding
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── Account info card ─────────────────────────────────────────── */}
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Account details</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">Account ID</dt>
                <dd className="font-mono text-gray-800 text-xs">{stripeAccountId}</dd>
              </div>
              {status.displayName && (
                <div className="flex justify-between">
                  <dt className="text-gray-500">Display name</dt>
                  <dd className="text-gray-800">{status.displayName}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-gray-500">Transfer capability</dt>
                <dd>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                      status.readyToReceivePayments
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {status.readyToReceivePayments ? 'Active' : 'Pending'}
                  </span>
                </dd>
              </div>
            </dl>
          </div>

          {/* Refresh button — re-fetches live status from Stripe */}
          <button
            onClick={() => fetchStatus(stripeAccountId)}
            disabled={loading}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh status
          </button>
        </div>
      )}
    </div>
  )
}
