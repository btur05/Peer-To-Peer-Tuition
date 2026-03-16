/**
 * Storefront — Public Product Listing
 *
 * A publicly accessible page (no login required) that displays all active
 * tutoring products. Customers can browse products and click "Buy Now" to
 * be redirected to Stripe's hosted Checkout page.
 *
 * Payment flow:
 *   1. Customer clicks "Buy Now" on a product
 *   2. Frontend calls the connect-checkout edge function with the product ID
 *   3. Edge function creates a Checkout Session with a destination charge
 *      (platform keeps 10%, seller receives 90%)
 *   4. Customer is redirected to Stripe Checkout
 *   5. After payment, Stripe redirects to /checkout/success
 */

import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, ShoppingBag, ArrowRight, Loader2, AlertCircle, Tag } from 'lucide-react'
import { supabase } from '../lib/supabase'

// ── Types ─────────────────────────────────────────────────────────────────────

interface StripePrice {
  unit_amount: number | null
  currency: string
}

interface Product {
  id: string
  name: string
  description: string | null
  default_price: StripePrice | null
  metadata: {
    connected_account_id?: string
    tutor_name?: string
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatPrice(unitAmount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
  }).format(unitAmount / 100)
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Storefront() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Track which product the user is currently buying (to show per-card spinner)
  const [buyingProductId, setBuyingProductId] = useState<string | null>(null)

  // ── Load products ─────────────────────────────────────────────────────────

  useEffect(() => {
    ;(async () => {
      try {
        // Calls connect-list-products which fetches active products from Stripe
        // with their default_price expanded. No auth required.
        const { data, error: fnError } = await supabase.functions.invoke(
          'connect-list-products',
        )
        if (fnError) throw new Error(fnError.message)
        setProducts((data as any)?.products ?? [])
      } catch (err) {
        setError(`Failed to load products: ${String(err)}`)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  // ── Handle purchase ───────────────────────────────────────────────────────

  const handleBuy = async (productId: string) => {
    setBuyingProductId(productId)

    try {
      // Calls the connect-checkout edge function which:
      //   1. Retrieves the product and price from Stripe server-side
      //   2. Creates a Checkout Session with a destination charge
      //   3. Returns the hosted Checkout URL
      const { data, error: fnError } = await supabase.functions.invoke('connect-checkout', {
        body: { productId },
      })

      if (fnError) throw new Error(fnError.message)
      if (!data?.url) throw new Error('No checkout URL returned')

      // Redirect to Stripe's hosted payment page.
      // After payment, Stripe sends the customer to /checkout/success.
      window.location.href = data.url
    } catch (err) {
      alert(`Could not start checkout: ${String(err)}`)
      setBuyingProductId(null)
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ── Simple nav header ──────────────────────────────────────────────── */}
      <header className="border-b border-gray-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
              <BookOpen className="h-4 w-4 text-white" />
            </div>
            <span className="text-base font-bold text-gray-900">TutorConnect</span>
          </Link>

          <div className="flex items-center gap-4">
            <Link
              to="/login"
              className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* ── Hero ───────────────────────────────────────────────────────────── */}
      <div className="bg-white border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-10">
          <div className="flex items-center gap-3 mb-3">
            <ShoppingBag className="h-6 w-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-gray-900">Tutoring Resources</h1>
          </div>
          <p className="text-gray-500 max-w-xl">
            Browse study packs, practice sets, and resources created by our verified tutors.
            Purchase securely via Stripe — your payment is protected.
          </p>
        </div>
      </div>

      {/* ── Product grid ───────────────────────────────────────────────────── */}
      <main className="max-w-6xl mx-auto px-4 py-10">
        {loading && (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <span className="ml-3 text-gray-500">Loading products…</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-5 max-w-lg">
            <AlertCircle className="h-5 w-5 text-red-500 mt-0.5 shrink-0" />
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <div className="text-center py-20">
            <ShoppingBag className="h-10 w-10 text-gray-300 mx-auto mb-3" />
            <h2 className="text-lg font-medium text-gray-700 mb-1">No products yet</h2>
            <p className="text-sm text-gray-400">
              Check back soon — tutors are adding resources regularly.
            </p>
          </div>
        )}

        {!loading && products.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product) => {
              const price = product.default_price
              const isBuying = buyingProductId === product.id

              return (
                <div
                  key={product.id}
                  className="group rounded-2xl border border-gray-200 bg-white p-6 flex flex-col shadow-sm hover:shadow-md transition-shadow"
                >
                  {/* Product icon placeholder */}
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 mb-4">
                    <BookOpen className="h-6 w-6 text-blue-600" />
                  </div>

                  {/* Product info */}
                  <h3 className="font-semibold text-gray-900 mb-1 line-clamp-2 leading-snug">
                    {product.name}
                  </h3>

                  {product.description && (
                    <p className="text-sm text-gray-500 mb-3 line-clamp-3 flex-1">
                      {product.description}
                    </p>
                  )}

                  {/* Seller badge */}
                  {product.metadata.tutor_name && (
                    <div className="flex items-center gap-1.5 mb-4">
                      <Tag className="h-3.5 w-3.5 text-gray-400" />
                      <span className="text-xs text-gray-400">
                        By {product.metadata.tutor_name}
                      </span>
                    </div>
                  )}

                  <div className="mt-auto pt-4 border-t border-gray-100 flex items-center justify-between">
                    {/* Price */}
                    <span className="text-xl font-bold text-gray-900">
                      {price?.unit_amount
                        ? formatPrice(price.unit_amount, price.currency)
                        : 'Free'}
                    </span>

                    {/* Buy button */}
                    <button
                      onClick={() => handleBuy(product.id)}
                      disabled={!!buyingProductId}
                      className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      {isBuying ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Redirecting…</span>
                        </>
                      ) : (
                        <>
                          <span>Buy now</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────────── */}
      <footer className="border-t border-gray-200 mt-16">
        <div className="max-w-6xl mx-auto px-4 py-6 flex items-center justify-between">
          <p className="text-xs text-gray-400">
            Payments powered by{' '}
            <span className="font-medium text-gray-500">Stripe</span>. Your details are
            never stored on TutorConnect.
          </p>
          <Link
            to="/login"
            className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          >
            Tutor sign in →
          </Link>
        </div>
      </footer>
    </div>
  )
}
