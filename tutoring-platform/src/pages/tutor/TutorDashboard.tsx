import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import {
  BookOpen,
  Star,
  DollarSign,
  Video,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  ShieldAlert,
  ClipboardList,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card'
import { Button } from '../../components/ui/button'
import { Badge } from '../../components/ui/badge'
import { Separator } from '../../components/ui/separator'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import type { ApplicationStatus, Booking, Review, UserRole } from '../../types/database'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function generateRoomUrl(bookingId: string): string {
  return `https://your-app.app.100ms.live/meeting/${bookingId}`
}

function StarDisplay({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            'h-4 w-4',
            n <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/30'
          )}
        />
      ))}
    </div>
  )
}

function slotDurationHours(start: string, end: string): number {
  const diff = new Date(end).getTime() - new Date(start).getTime()
  return diff / (1000 * 60 * 60)
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface BookingWithDetails extends Booking {
  slot: {
    id: string
    tutor_id: string
    start_time: string
    end_time: string
    is_booked: boolean
    created_at: string
  }
  student: { id: string; full_name: string; avatar_url: string | null; role: UserRole; created_at: string }
}

interface DashboardStats {
  totalLessons: number
  avgRating: number
  totalEarnings: number
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TutorDashboard() {
  const { profile } = useAuthStore()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [stats, setStats] = useState<DashboardStats>({ totalLessons: 0, avgRating: 0, totalEarnings: 0 })
  const [upcomingBookings, setUpcomingBookings] = useState<BookingWithDetails[]>([])
  const [pendingBookings, setPendingBookings] = useState<BookingWithDetails[]>([])
  const [recentReviews, setRecentReviews] = useState<Review[]>([])
  const [_tutorHourlyRate, setTutorHourlyRate] = useState(0)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [applicationStatus, setApplicationStatus] = useState<ApplicationStatus | null>(null)
  const [hasInterviewAnswers, setHasInterviewAnswers] = useState<boolean | null>(null)

  useEffect(() => {
    if (profile?.id) {
      fetchDashboardData()
    }
  }, [profile?.id])

  async function fetchDashboardData() {
    if (!profile?.id) return
    setLoading(true)
    try {
      await Promise.all([
        fetchTutorProfile(),
        fetchBookings(),
        fetchReviews(),
      ])
    } finally {
      setLoading(false)
    }
  }

  async function fetchTutorProfile() {
    const { data } = await supabase
      .from('tutor_profiles')
      .select('hourly_rate, application_status, interview_answers')
      .eq('user_id', profile!.id)
      .single()
    if (data) {
      setTutorHourlyRate(data.hourly_rate)
      setApplicationStatus((data.application_status ?? 'pending_interview') as ApplicationStatus)
      setHasInterviewAnswers(data.interview_answers !== null)
    }
    return data
  }

  async function fetchBookings() {
    const { data, error } = await supabase
      .from('bookings')
      .select(`
        *,
        slot:availability_slots(*),
        student:profiles!bookings_student_id_fkey(*)
      `)
      .eq('tutor_id', profile!.id)
      .order('created_at', { ascending: false })

    if (error) {
      toast({ title: 'Error', description: 'Failed to load bookings.', variant: 'destructive' })
      return
    }

    const all = (data ?? []) as BookingWithDetails[]
    const now = new Date()

    // Completed stats
    const completed = all.filter((b) => b.status === 'completed')
    const { data: tutorData } = await supabase
      .from('tutor_profiles')
      .select('hourly_rate')
      .eq('user_id', profile!.id)
      .single()
    const rate = tutorData?.hourly_rate ?? 0
    const earnings = completed.reduce((sum, b) => {
      if (!b.slot) return sum
      return sum + rate * slotDurationHours(b.slot.start_time, b.slot.end_time)
    }, 0)

    // Reviews for avg rating
    const { data: reviewData } = await supabase
      .from('reviews')
      .select('rating')
      .eq('tutor_id', profile!.id)
    const ratings = (reviewData ?? []).map((r) => r.rating)
    const avgRating = ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0

    setStats({ totalLessons: completed.length, avgRating, totalEarnings: earnings })

    // Upcoming: confirmed bookings whose slot start_time is in the future
    const upcoming = all.filter(
      (b) => b.status === 'confirmed' && b.slot && new Date(b.slot.start_time) > now
    )
    setUpcomingBookings(upcoming)

    // Pending
    const pending = all.filter((b) => b.status === 'pending')
    setPendingBookings(pending)
  }

  async function fetchReviews() {
    const { data, error } = await supabase
      .from('reviews')
      .select(`*, parent:profiles!reviews_parent_id_fkey(*)`)
      .eq('tutor_id', profile!.id)
      .order('created_at', { ascending: false })
      .limit(3)

    if (!error) setRecentReviews((data ?? []) as Review[])
  }

  async function handleAccept(booking: BookingWithDetails) {
    setActionLoading(booking.id)
    try {
      const roomUrl = generateRoomUrl(booking.id)

      const { error } = await supabase
        .from('bookings')
        .update({ status: 'confirmed', lesson_url: roomUrl, updated_at: new Date().toISOString() })
        .eq('id', booking.id)

      if (error) throw error

      // Log to admin_logs
      await supabase.from('admin_logs').insert({
        actor_id: profile!.id,
        action: 'booking_accepted',
        target_id: booking.id,
        metadata: { tutor_id: profile!.id, student_id: booking.student_id, room_url: roomUrl },
      })

      toast({ title: 'Booking accepted', description: 'The lesson has been confirmed.' })
      await fetchBookings()
    } catch {
      toast({ title: 'Error', description: 'Failed to accept booking.', variant: 'destructive' })
    } finally {
      setActionLoading(null)
    }
  }

  async function handleDecline(booking: BookingWithDetails) {
    setActionLoading(booking.id)
    try {
      const { error } = await supabase
        .from('bookings')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', booking.id)

      if (error) throw error

      // Free up the slot
      await supabase
        .from('availability_slots')
        .update({ is_booked: false })
        .eq('id', booking.slot_id)

      await supabase.from('admin_logs').insert({
        actor_id: profile!.id,
        action: 'booking_declined',
        target_id: booking.id,
        metadata: { tutor_id: profile!.id, student_id: booking.student_id },
      })

      toast({ title: 'Booking declined', description: 'The booking has been cancelled.' })
      await fetchBookings()
    } catch {
      toast({ title: 'Error', description: 'Failed to decline booking.', variant: 'destructive' })
    } finally {
      setActionLoading(null)
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm">Loading dashboard…</p>
        </div>
      </div>
    )
  }

  // ── Pending / Rejected state ────────────────────────────────
  if (applicationStatus && applicationStatus !== 'approved') {
    const isRejected = applicationStatus === 'rejected'
    const needsApplication = !hasInterviewAnswers

    return (
      <div className="space-y-6 p-6 max-w-2xl mx-auto">
        <Card className="border-0 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent">
          <CardHeader>
            <CardTitle className="text-2xl">
              Welcome, {profile?.full_name ?? 'Tutor'} 👋
            </CardTitle>
            <CardDescription>
              {isRejected
                ? 'Your tutor application was not approved at this time.'
                : needsApplication
                ? 'Please complete your application to get started.'
                : 'Your application is currently under review.'}
            </CardDescription>
          </CardHeader>
        </Card>

        {isRejected ? (
          <Card className="border-red-200 bg-red-50/40">
            <CardContent className="pt-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 shrink-0">
                  <XCircle className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <p className="font-semibold text-red-800">Application Not Approved</p>
                  <p className="text-sm text-red-700 mt-1">
                    Unfortunately your application was not approved at this time. Please contact
                    the admin team for more information or to discuss next steps.
                  </p>
                </div>
              </div>
              <Button onClick={() => navigate('/tutor/chat')} variant="outline" className="gap-2">
                <ShieldAlert className="h-4 w-4" />
                Message Admin
              </Button>
            </CardContent>
          </Card>
        ) : needsApplication ? (
          <Card className="border-amber-200 bg-amber-50/40">
            <CardContent className="pt-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 shrink-0">
                  <ClipboardList className="h-5 w-5 text-amber-600" />
                </div>
                <div>
                  <p className="font-semibold text-amber-800">Complete Your Application</p>
                  <p className="text-sm text-amber-700 mt-1">
                    To become a tutor on TutorConnect you need to complete a short questionnaire.
                    Once submitted, our team will review your answers and contact you to arrange a
                    brief verbal interview.
                  </p>
                </div>
              </div>
              <Button onClick={() => navigate('/tutor/application')} className="gap-2">
                <ClipboardList className="h-4 w-4" />
                Start Application
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-blue-200 bg-blue-50/40">
            <CardContent className="pt-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 shrink-0">
                  <Clock className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="font-semibold text-blue-800">Application Under Review</p>
                  <p className="text-sm text-blue-700 mt-1">
                    Your application has been submitted and is being reviewed by our team. We will
                    contact you on the phone number you provided to arrange a short verbal
                    interview before approving your account.
                  </p>
                </div>
              </div>
              <Button onClick={() => navigate('/tutor/chat')} variant="outline" className="gap-2">
                <ShieldAlert className="h-4 w-4" />
                Message Admin
              </Button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              While your application is pending you can message the admin team via the{' '}
              <button
                className="text-blue-600 underline underline-offset-2"
                onClick={() => navigate('/tutor/chat')}
              >
                Messages
              </button>{' '}
              page. Full platform access including setting your availability and accepting bookings
              will be enabled once your account is approved.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-8 p-6 max-w-5xl mx-auto">

      {/* Welcome */}
      <Card className="border-0 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent">
        <CardHeader>
          <CardTitle className="text-2xl">
            Welcome back, {profile?.full_name ?? 'Tutor'} 👋
          </CardTitle>
          <CardDescription>Here's what's happening with your lessons today.</CardDescription>
        </CardHeader>
      </Card>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Lessons</p>
                <p className="text-3xl font-bold mt-1">{stats.totalLessons}</p>
              </div>
              <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center">
                <BookOpen className="h-6 w-6 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Average Rating</p>
                <p className="text-3xl font-bold mt-1">
                  {stats.avgRating > 0 ? stats.avgRating.toFixed(1) : '—'}
                </p>
                {stats.avgRating > 0 && (
                  <StarDisplay rating={Math.round(stats.avgRating)} />
                )}
              </div>
              <div className="h-12 w-12 rounded-full bg-yellow-100 flex items-center justify-center">
                <Star className="h-6 w-6 text-yellow-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Earnings</p>
                <p className="text-3xl font-bold mt-1">£{stats.totalEarnings.toFixed(2)}</p>
              </div>
              <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center">
                <DollarSign className="h-6 w-6 text-green-600" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Upcoming confirmed lessons */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Clock className="h-5 w-5 text-primary" />
            Upcoming Lessons
          </CardTitle>
          <CardDescription>Your next confirmed sessions</CardDescription>
        </CardHeader>
        <CardContent>
          {upcomingBookings.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
              <AlertCircle className="h-8 w-8" />
              <p className="text-sm">No upcoming lessons.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {upcomingBookings.map((booking, idx) => (
                <li key={booking.id}>
                  {idx > 0 && <Separator className="mb-3" />}
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {booking.student?.full_name ?? 'Unknown Student'}
                      </p>
                      {booking.slot && (
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {format(new Date(booking.slot.start_time), 'EEE, d MMM yyyy • HH:mm')}
                          {' – '}
                          {format(new Date(booking.slot.end_time), 'HH:mm')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="success">Confirmed</Badge>
                      {booking.lesson_url ? (
                        <Button
                          size="sm"
                          className="gap-1.5"
                          onClick={() => window.open(booking.lesson_url!, '_blank')}
                        >
                          <Video className="h-4 w-4" />
                          Start Lesson
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" disabled className="gap-1.5">
                          <Video className="h-4 w-4" />
                          No Room Yet
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Pending bookings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <AlertCircle className="h-5 w-5 text-yellow-500" />
            Pending Requests
            {pendingBookings.length > 0 && (
              <Badge variant="warning" className="ml-1">{pendingBookings.length}</Badge>
            )}
          </CardTitle>
          <CardDescription>Accept or decline incoming booking requests</CardDescription>
        </CardHeader>
        <CardContent>
          {pendingBookings.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
              <CheckCircle className="h-8 w-8" />
              <p className="text-sm">All caught up — no pending requests.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {pendingBookings.map((booking, idx) => (
                <li key={booking.id}>
                  {idx > 0 && <Separator className="mb-3" />}
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {booking.student?.full_name ?? 'Unknown Student'}
                      </p>
                      {booking.slot && (
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {format(new Date(booking.slot.start_time), 'EEE, d MMM yyyy • HH:mm')}
                          {' – '}
                          {format(new Date(booking.slot.end_time), 'HH:mm')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 text-green-600 border-green-300 hover:bg-green-50"
                        disabled={actionLoading === booking.id}
                        onClick={() => handleAccept(booking)}
                      >
                        <CheckCircle className="h-4 w-4" />
                        Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
                        disabled={actionLoading === booking.id}
                        onClick={() => handleDecline(booking)}
                      >
                        <XCircle className="h-4 w-4" />
                        Decline
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Recent reviews */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Star className="h-5 w-5 text-yellow-400 fill-yellow-400" />
            Recent Reviews
          </CardTitle>
          <CardDescription>Latest feedback from parents</CardDescription>
        </CardHeader>
        <CardContent>
          {recentReviews.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
              <Star className="h-8 w-8" />
              <p className="text-sm">No reviews yet. Complete your first lesson to get started!</p>
            </div>
          ) : (
            <ul className="space-y-4">
              {recentReviews.map((review, idx) => {
                const rev = review as Review & { parent?: { full_name: string } }
                return (
                  <li key={review.id}>
                    {idx > 0 && <Separator className="mb-4" />}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium text-sm">{rev.parent?.full_name ?? 'Anonymous'}</p>
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(review.created_at), 'd MMM yyyy')}
                        </span>
                      </div>
                      <StarDisplay rating={review.rating} />
                      {review.comment && (
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          "{review.comment}"
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
