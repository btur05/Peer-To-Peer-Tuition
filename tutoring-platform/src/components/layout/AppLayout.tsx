import { useEffect } from 'react'
import { Outlet, Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import Sidebar from './Sidebar'

export default function AppLayout() {
  const { profile, loading, user, fetchProfile } = useAuthStore()
  const location = useLocation()

  // If we have a user but no profile loaded yet, attempt a fetch.
  // This handles page refreshes where the auth session is restored but
  // the profile has not been fetched into the store.
  useEffect(() => {
    if (user && !profile && !loading) {
      fetchProfile(user.id)
    }
  }, [user, profile, loading, fetchProfile])

  // ── While auth is initialising, show a full-screen spinner ──
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="text-sm text-gray-500">Loading…</p>
        </div>
      </div>
    )
  }

  // ── No authenticated user → redirect to login ──
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  // ── User exists but profile not yet available ──
  // (e.g. still fetching after the useEffect above fired)
  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="text-sm text-gray-500">Setting up your account…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sidebar — fixed on desktop, drawer on mobile */}
      <Sidebar role={profile.role} />

      {/* Main content — offset by sidebar width on desktop */}
      <main className="lg:pl-60">
        {/* Top padding on mobile so content isn't hidden behind the hamburger */}
        <div className="px-4 py-6 pt-16 lg:pt-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
