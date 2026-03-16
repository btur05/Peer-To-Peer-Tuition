import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { supabase } from './lib/supabase'
import { Toaster } from './components/ui/toaster'

// Layout
import AppLayout from './components/layout/AppLayout'

// Auth pages
import Login from './pages/Login'
import Register from './pages/Register'
import NotFound from './pages/NotFound'

// Student pages
import StudentDashboard from './pages/student/StudentDashboard'
import StudentChat from './pages/student/StudentChat'
import StudentResources from './pages/student/StudentResources'

// Parent pages
import ParentDashboard from './pages/parent/ParentDashboard'
import BookLessons from './pages/parent/BookLessons'
import LessonHistory from './pages/parent/LessonHistory'
import LeaveReview from './pages/parent/LeaveReview'
import BookingSuccess from './pages/parent/BookingSuccess'

// Tutor pages
import TutorDashboard from './pages/tutor/TutorDashboard'
import TutorApplication from './pages/tutor/TutorApplication'
import TutorAvailability from './pages/tutor/TutorAvailability'
import TutorProfile from './pages/tutor/TutorProfile'
import TutorBookings from './pages/tutor/TutorBookings'
import TutorReviews from './pages/tutor/TutorReviews'
import TutorChat from './pages/tutor/TutorChat'

// Parent chat
import ParentChat from './pages/parent/ParentChat'

// Admin pages
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminTutors from './pages/admin/AdminTutors'
import AdminApprovals from './pages/admin/AdminApprovals'
import AdminStats from './pages/admin/AdminStats'
import AdminUsers from './pages/admin/AdminUsers'
import AdminChat from './pages/admin/AdminChat'
import AdminProducts from './pages/admin/AdminProducts'

// Stripe Connect pages
import TutorConnect from './pages/tutor/TutorConnect'
import Storefront from './pages/Storefront'
import CheckoutSuccess from './pages/CheckoutSuccess'

function RoleRedirect() {
  const { profile } = useAuthStore()
  if (!profile) return <Navigate to="/login" replace />
  switch (profile.role) {
    case 'student': return <Navigate to="/student" replace />
    case 'parent': return <Navigate to="/parent" replace />
    case 'tutor': return <Navigate to="/tutor" replace />
    case 'admin': return <Navigate to="/admin" replace />
    default: return <Navigate to="/login" replace />
  }
}

export default function App() {
  const { setUser, setSession, setLoading, fetchProfile } = useAuthStore()

  useEffect(() => {
    // Initialize auth state
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchProfile(session.user.id).finally(() => setLoading(false))
      } else {
        setLoading(false)
      }
    })

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        fetchProfile(session.user.id)
      }
    })

    return () => subscription.unsubscribe()
  }, [setUser, setSession, setLoading, fetchProfile])

  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Public Stripe Connect routes — no auth required */}
        <Route path="/storefront" element={<Storefront />} />
        <Route path="/checkout/success" element={<CheckoutSuccess />} />

        {/* Root redirect based on role */}
        <Route path="/" element={<AppLayout />}>
          <Route index element={<RoleRedirect />} />

          {/* Student routes */}
          <Route path="student" element={<StudentDashboard />} />
          <Route path="student/chat" element={<StudentChat />} />
          <Route path="student/resources" element={<StudentResources />} />

          {/* Parent routes */}
          <Route path="parent" element={<ParentDashboard />} />
          <Route path="parent/book" element={<BookLessons />} />
          <Route path="parent/history" element={<LessonHistory />} />
          <Route path="parent/review/:bookingId" element={<LeaveReview />} />
          <Route path="parent/booking-success" element={<BookingSuccess />} />
          <Route path="parent/chat" element={<ParentChat />} />

          {/* Tutor routes */}
          <Route path="tutor" element={<TutorDashboard />} />
          <Route path="tutor/application" element={<TutorApplication />} />
          <Route path="tutor/availability" element={<TutorAvailability />} />
          <Route path="tutor/bookings" element={<TutorBookings />} />
          <Route path="tutor/profile" element={<TutorProfile />} />
          <Route path="tutor/reviews" element={<TutorReviews />} />
          <Route path="tutor/chat" element={<TutorChat />} />
          {/* Stripe Connect onboarding for tutors */}
          <Route path="tutor/connect" element={<TutorConnect />} />

          {/* Admin routes */}
          <Route path="admin" element={<AdminDashboard />} />
          <Route path="admin/tutors" element={<AdminTutors />} />
          <Route path="admin/approvals" element={<AdminApprovals />} />
          <Route path="admin/stats" element={<AdminStats />} />
          <Route path="admin/users" element={<AdminUsers />} />
          <Route path="admin/chat" element={<AdminChat />} />
          {/* Stripe Connect product management */}
          <Route path="admin/products" element={<AdminProducts />} />
        </Route>

        {/* 404 */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toaster />
    </BrowserRouter>
  )
}
