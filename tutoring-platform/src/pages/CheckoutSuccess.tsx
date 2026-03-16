/**
 * CheckoutSuccess — Post-Payment Confirmation Page
 *
 * Customers land here after completing a purchase on Stripe Checkout.
 * The URL includes ?session_id=cs_... which can be used to look up
 * the order details if needed.
 *
 * This is a public page — no authentication required.
 */

import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle, BookOpen, ShoppingBag, ArrowLeft } from 'lucide-react'

export default function CheckoutSuccess() {
  const [searchParams] = useSearchParams()
  // The Stripe Checkout Session ID — can be used to look up order details
  // e.g. by calling stripe.checkout.sessions.retrieve(sessionId) in an edge function
  const sessionId = searchParams.get('session_id')

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Simple header */}
      <header className="border-b border-gray-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center">
          <Link to="/storefront" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
              <BookOpen className="h-4 w-4 text-white" />
            </div>
            <span className="text-base font-bold text-gray-900">TutorConnect</span>
          </Link>
        </div>
      </header>

      {/* Success card */}
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full text-center">
          {/* Success icon */}
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-green-100 mx-auto mb-6">
            <CheckCircle className="h-10 w-10 text-green-600" />
          </div>

          <h1 className="text-2xl font-bold text-gray-900 mb-2">Payment successful!</h1>
          <p className="text-gray-500 mb-2">
            Thank you for your purchase. A confirmation has been sent to your email.
          </p>
          <p className="text-gray-400 text-sm mb-8">
            The tutor will be notified and you'll receive access to your resource shortly.
          </p>

          {/* Show the session ID for reference — useful for support queries */}
          {sessionId && (
            <div className="rounded-lg bg-gray-100 px-4 py-3 mb-8">
              <p className="text-xs text-gray-500 mb-0.5">Order reference</p>
              <p className="font-mono text-xs text-gray-700 break-all">{sessionId}</p>
            </div>
          )}

          {/* Navigation CTAs */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/storefront"
              className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to storefront
            </Link>

            <Link
              to="/login"
              className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <ShoppingBag className="h-4 w-4" />
              Sign in to TutorConnect
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
