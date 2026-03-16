/**
 * AdminProducts — Stripe Product Management Page
 *
 * Allows admins to:
 *   1. View all existing Stripe products linked to connected tutors
 *   2. Create new products at the platform level
 *
 * Products are created at the platform level (not on connected accounts) with
 * the connected_account_id stored in product metadata. During checkout, funds
 * are routed to the correct tutor via a destination charge.
 */

import { useState, useEffect, useCallback } from 'react'
import { Package, Plus, DollarSign, Loader2, AlertCircle, CheckCircle, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'

// ── Types ─────────────────────────────────────────────────────────────────────

interface StripePrice {
  id: string
  unit_amount: number | null
  currency: string
}

interface StripeProduct {
  id: string
  name: string
  description: string | null
  active: boolean
  default_price: StripePrice | null
  metadata: {
    connected_account_id?: string
    tutor_name?: string
  }
}

interface ConnectedTutor {
  user_id: string
  stripe_account_id: string
  full_name: string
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

export default function AdminProducts() {
  // ── State ─────────────────────────────────────────────────────────────────

  const [products, setProducts] = useState<StripeProduct[]>([])
  const [tutors, setTutors] = useState<ConnectedTutor[]>([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [loadingTutors, setLoadingTutors] = useState(true)
  const [creating, setCreating] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Form fields
  const [productName, setProductName] = useState('')
  const [productDescription, setProductDescription] = useState('')
  const [priceDisplay, setPriceDisplay] = useState('') // User enters "9.99", we convert to cents
  const [currency, setCurrency] = useState('usd')
  const [selectedTutorId, setSelectedTutorId] = useState('')

  // ── Load data ─────────────────────────────────────────────────────────────

  // Fetch products from Stripe via the edge function
  const loadProducts = useCallback(async () => {
    setLoadingProducts(true)
    try {
      const { data, error: fnError } = await supabase.functions.invoke('connect-list-products')
      if (fnError) throw new Error(fnError.message)
      setProducts((data as any)?.products ?? [])
    } catch (err) {
      setError(`Failed to load products: ${String(err)}`)
    } finally {
      setLoadingProducts(false)
    }
  }, [])

  // Fetch tutors who have a connected Stripe account from Supabase
  const loadTutors = useCallback(async () => {
    setLoadingTutors(true)
    try {
      // Join tutor_profiles with profiles to get the tutor's display name
      const { data, error: dbError } = await supabase
        .from('tutor_profiles')
        .select('user_id, stripe_account_id, profiles(full_name)')
        .not('stripe_account_id', 'is', null)

      if (dbError) throw new Error(dbError.message)

      const mapped: ConnectedTutor[] = (data ?? []).map((row: any) => ({
        user_id: row.user_id,
        stripe_account_id: row.stripe_account_id,
        full_name: row.profiles?.full_name ?? 'Unknown Tutor',
      }))

      setTutors(mapped)
    } catch (err) {
      setError(`Failed to load connected tutors: ${String(err)}`)
    } finally {
      setLoadingTutors(false)
    }
  }, [])

  useEffect(() => {
    loadProducts()
    loadTutors()
  }, [loadProducts, loadTutors])

  // ── Create product ────────────────────────────────────────────────────────

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!productName.trim() || !priceDisplay || !selectedTutorId) return

    setCreating(true)
    setError(null)
    setSuccessMsg(null)

    // Find the selected tutor to get both their account ID and display name
    const tutor = tutors.find((t) => t.user_id === selectedTutorId)
    if (!tutor) {
      setError('Selected tutor not found')
      setCreating(false)
      return
    }

    // Convert the price from dollars (e.g. "9.99") to cents (e.g. 999)
    const priceInCents = Math.round(parseFloat(priceDisplay) * 100)
    if (isNaN(priceInCents) || priceInCents < 50) {
      setError('Price must be at least $0.50')
      setCreating(false)
      return
    }

    try {
      // Calls the connect-create-product edge function which creates the product
      // at the platform level with the connected account ID in metadata.
      const { data, error: fnError } = await supabase.functions.invoke(
        'connect-create-product',
        {
          body: {
            name: productName.trim(),
            description: productDescription.trim() || undefined,
            priceInCents,
            currency,
            // The connected account ID is stored in product metadata.
            // The checkout endpoint reads this to set transfer_data.destination.
            connectedAccountId: tutor.stripe_account_id,
            tutorName: tutor.full_name,
          },
        },
      )

      if (fnError) throw new Error(fnError.message)

      setSuccessMsg(`Product "${(data as any).product.name}" created successfully.`)

      // Reset form
      setProductName('')
      setProductDescription('')
      setPriceDisplay('')
      setCurrency('usd')
      setSelectedTutorId('')
      setShowForm(false)

      // Refresh the product list
      await loadProducts()
    } catch (err) {
      setError(`Failed to create product: ${String(err)}`)
    } finally {
      setCreating(false)
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const loading = loadingProducts || loadingTutors

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Page header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600">
            <Package className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Products</h1>
            <p className="text-sm text-gray-500">
              Manage tutoring products available in the storefront
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setShowForm((v) => !v)
            setError(null)
            setSuccessMsg(null)
          }}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Product
        </button>
      </div>

      {/* Success banner */}
      {successMsg && (
        <div className="mb-6 flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-4">
          <CheckCircle className="h-5 w-5 text-green-600 shrink-0" />
          <p className="text-sm text-green-700 flex-1">{successMsg}</p>
          <button onClick={() => setSuccessMsg(null)}>
            <X className="h-4 w-4 text-green-500" />
          </button>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
          <AlertCircle className="h-5 w-5 text-red-500 mt-0.5 shrink-0" />
          <p className="text-sm text-red-700 flex-1">{error}</p>
          <button onClick={() => setError(null)}>
            <X className="h-4 w-4 text-red-400" />
          </button>
        </div>
      )}

      {/* ── Create product form ─────────────────────────────────────────────── */}
      {showForm && (
        <div className="mb-8 rounded-xl border border-blue-200 bg-blue-50 p-6">
          <h2 className="text-base font-semibold text-gray-900 mb-1">Create a new product</h2>
          <p className="text-xs text-gray-500 mb-5">
            Products are created at the platform level. The tutor you select will receive
            90% of each purchase as a payout to their Stripe account.
          </p>

          <form onSubmit={handleCreateProduct} className="space-y-4">
            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Product name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. GCSE Maths Revision Pack"
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                placeholder="Optional product description shown on the storefront and Stripe Checkout"
                rows={2}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 resize-none"
              />
            </div>

            {/* Price + Currency */}
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Price <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="number"
                    min="0.50"
                    step="0.01"
                    value={priceDisplay}
                    onChange={(e) => setPriceDisplay(e.target.value)}
                    placeholder="9.99"
                    required
                    className="w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <p className="mt-1 text-xs text-gray-400">Minimum $0.50</p>
              </div>

              <div className="w-32">
                <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="usd">USD ($)</option>
                  <option value="gbp">GBP (£)</option>
                  <option value="eur">EUR (€)</option>
                  <option value="cad">CAD (C$)</option>
                  <option value="aud">AUD (A$)</option>
                </select>
              </div>
            </div>

            {/* Tutor selector */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Seller (connected tutor) <span className="text-red-500">*</span>
              </label>
              {loadingTutors ? (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading tutors…
                </div>
              ) : tutors.length === 0 ? (
                <div className="rounded-lg border border-orange-200 bg-orange-50 p-3">
                  <p className="text-sm text-orange-700">
                    No tutors have connected their Stripe account yet. Tutors must complete
                    onboarding at <strong>Dashboard → Payment Account</strong> before products
                    can be created for them.
                  </p>
                </div>
              ) : (
                <select
                  value={selectedTutorId}
                  onChange={(e) => setSelectedTutorId(e.target.value)}
                  required
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Select a tutor…</option>
                  {tutors.map((t) => (
                    <option key={t.user_id} value={t.user_id}>
                      {t.full_name} — {t.stripe_account_id}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="submit"
                disabled={creating || tutors.length === 0}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating…
                  </>
                ) : (
                  'Create product'
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Product list ────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <span className="ml-3 text-gray-500">Loading products…</span>
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
          <Package className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <h3 className="text-base font-medium text-gray-700 mb-1">No products yet</h3>
          <p className="text-sm text-gray-400">
            Click "New Product" to create your first tutoring product.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {products.map((product) => {
            const price = product.default_price
            return (
              <div
                key={product.id}
                className="rounded-xl border border-gray-200 bg-white p-5 flex items-start gap-4"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 shrink-0">
                  <Package className="h-5 w-5 text-gray-500" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-gray-900 text-sm">{product.name}</h3>
                    {price?.unit_amount && (
                      <span className="font-semibold text-gray-900 text-sm shrink-0">
                        {formatPrice(price.unit_amount, price.currency)}
                      </span>
                    )}
                  </div>

                  {product.description && (
                    <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                      {product.description}
                    </p>
                  )}

                  <div className="flex items-center gap-3 mt-2">
                    {product.metadata.tutor_name && (
                      <span className="text-xs text-gray-400">
                        Seller: {product.metadata.tutor_name}
                      </span>
                    )}
                    <span className="font-mono text-xs text-gray-300">
                      {product.id}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
