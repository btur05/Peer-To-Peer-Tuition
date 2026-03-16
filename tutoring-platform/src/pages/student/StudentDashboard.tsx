import { useEffect, useState } from 'react'
import { differenceInMinutes, format, parseISO } from 'date-fns'
import { CalendarClock, CheckCircle2, Video, UserCheck, UserX, Bell } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/authStore'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { useToast } from '../../hooks/use-toast'
import type { Booking, Profile } from '../../types/database'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type BookingWithRelations = Booking & {
  slot: {
    start_time: string
    end_time: string
  }
  tutor: {
    full_name: string
  }
}

interface PendingLinkRequest {
  id: string
  parent_id: string
  parent: Profile
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Returns true if the lesson should be joinable:
 *   • starts within the next 5 minutes (countdown window), OR
 *   • has already started but not yet ended (slot is still in progress)
 */
function isJoinable(startTime: string, endTime: string): boolean {
  const now = new Date()
  const start = parseISO(startTime)
  const end = parseISO(endTime)

  // Already ended → not joinable
  if (now > end) return false

  // Started but not ended → joinable
  if (now >= start) return true

  // Starts within the next 5 minutes → joinable
  const minutesUntilStart = differenceInMinutes(start, now)
  return minutesUntilStart <= 5
}

function statusVariant(status: string): 'default' | 'success' | 'secondary' | 'destructive' | 'warning' | 'outline' {
  switch (status) {
    case 'confirmed': return 'success'
    case 'completed': return 'secondary'
    case 'cancelled': return 'destructive'
    case 'pending': return 'warning'
    default: return 'outline'
  }
}

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

function BookingSkeleton() {
  return (
    <div className="animate-pulse space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center justify-between rounded-lg border p-4">
          <div className="space-y-2">
            <div className="h-4 w-40 rounded bg-muted" />
            <div className="h-3 w-28 rounded bg-muted" />
          </div>
          <div className="h-8 w-24 rounded bg-muted" />
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function StudentDashboard() {
  const { profile } = useAuthStore()
  const { toast } = useToast()

  const [upcomingBookings, setUpcomingBookings] = useState<BookingWithRelations[]>([])
  const [pastBookings, setPastBookings] = useState<BookingWithRelations[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Pending parent link requests
  const [pendingRequests, setPendingRequests] = useState<PendingLinkRequest[]>([])
  const [respondingTo, setRespondingTo] = useState<string | null>(null)

  // Re-evaluate join-button eligibility every 30 seconds without a full refetch
  const [, setTick] = useState(0)
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 30_000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!profile?.id) return

    async function fetchBookings() {
      setLoading(true)
      setError(null)

      const { data, error: fetchError } = await supabase
        .from('bookings')
        .select(`
          *,
          slot:availability_slots ( start_time, end_time ),
          tutor:profiles!bookings_tutor_id_fkey ( full_name )
        `)
        .eq('student_id', profile!.id)
        .in('status', ['confirmed', 'completed'])
        .order('created_at', { ascending: false })

      if (fetchError) {
        setError('Failed to load your lessons. Please try again.')
        setLoading(false)
        return
      }

      const bookings = (data ?? []) as BookingWithRelations[]

      // Separate confirmed (upcoming) from completed (past), sort upcoming by slot start ASC
      const upcoming = bookings
        .filter((b) => b.status === 'confirmed')
        .sort((a, b) =>
          new Date(a.slot.start_time).getTime() - new Date(b.slot.start_time).getTime()
        )

      const past = bookings
        .filter((b) => b.status === 'completed')
        .sort((a, b) =>
          new Date(b.slot.start_time).getTime() - new Date(a.slot.start_time).getTime()
        )

      setUpcomingBookings(upcoming)
      setPastBookings(past)
      setLoading(false)
    }

    async function fetchPendingRequests() {
      const { data, error: fetchError } = await supabase
        .from('parent_student_links')
        .select('id, parent_id')
        .eq('student_id', profile!.id)
        .eq('status', 'pending')

      if (fetchError || !data || data.length === 0) return

      const parentIds = data.map((r) => r.parent_id)
      const { data: parents } = await supabase
        .from('profiles')
        .select('*')
        .in('id', parentIds)

      if (!parents) return

      const requests: PendingLinkRequest[] = data.map((r) => ({
        id: r.id,
        parent_id: r.parent_id,
        parent: parents.find((p) => p.id === r.parent_id)!,
      })).filter((r) => r.parent)

      setPendingRequests(requests)
    }

    fetchBookings()
    fetchPendingRequests()
  }, [profile?.id])

  const handleRespondToRequest = async (linkId: string, accept: boolean) => {
    setRespondingTo(linkId)

    if (accept) {
      const { error } = await supabase
        .from('parent_student_links')
        .update({ status: 'accepted' })
        .eq('id', linkId)

      if (error) {
        toast({ title: 'Error', description: 'Failed to accept request.', variant: 'destructive' })
        setRespondingTo(null)
        return
      }
      toast({ title: 'Request accepted', description: 'The parent account is now linked to yours.' })
    } else {
      const { error } = await supabase
        .from('parent_student_links')
        .delete()
        .eq('id', linkId)

      if (error) {
        toast({ title: 'Error', description: 'Failed to decline request.', variant: 'destructive' })
        setRespondingTo(null)
        return
      }
      toast({ title: 'Request declined', description: 'The link request has been declined.' })
    }

    setPendingRequests((prev) => prev.filter((r) => r.id !== linkId))
    setRespondingTo(null)
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6">
      {/* Welcome */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Welcome back{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}!
        </h1>
        <p className="mt-1 text-muted-foreground">
          Here's an overview of your upcoming and past lessons.
        </p>
      </div>

      {/* Pending Parent Link Requests */}
      {pendingRequests.length > 0 && (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-amber-800">
              <Bell className="h-4 w-4" />
              Parent Link Requests ({pendingRequests.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingRequests.map((req) => (
              <div key={req.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-md bg-white border px-4 py-3">
                <div>
                  <p className="font-medium text-sm">{req.parent.full_name}</p>
                  <p className="text-xs text-muted-foreground">
                    wants to link their parent account to yours
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive border-destructive hover:bg-destructive/10 flex items-center gap-1"
                    disabled={respondingTo === req.id}
                    onClick={() => handleRespondToRequest(req.id, false)}
                  >
                    <UserX className="h-3.5 w-3.5" />
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    className="flex items-center gap-1"
                    disabled={respondingTo === req.id}
                    onClick={() => handleRespondToRequest(req.id, true)}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Accept
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Upcoming Lessons                                                      */}
      {/* ------------------------------------------------------------------ */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarClock className="h-5 w-5 text-primary" />
            Upcoming Lessons
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <BookingSkeleton />
          ) : upcomingBookings.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              You have no upcoming lessons. Book a tutor to get started!
            </p>
          ) : (
            <ul className="divide-y">
              {upcomingBookings.map((booking) => {
                const joinable = isJoinable(booking.slot.start_time, booking.slot.end_time)
                const startDate = parseISO(booking.slot.start_time)

                return (
                  <li key={booking.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <p className="font-medium">{booking.tutor?.full_name ?? 'Unknown Tutor'}</p>
                      <p className="text-sm text-muted-foreground">
                        {format(startDate, 'EEEE, d MMMM yyyy')} &middot;{' '}
                        {format(startDate, 'h:mm a')}
                      </p>
                      {/* Subject placeholder — real subject data lives on tutor_profiles.subjects */}
                      <p className="text-xs text-muted-foreground">Subject: General Tutoring</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={statusVariant(booking.status)}>
                        {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                      </Badge>
                      <Button
                        size="sm"
                        disabled={!joinable || !booking.lesson_url}
                        onClick={() => {
                          if (booking.lesson_url) {
                            window.open(booking.lesson_url, '_blank', 'noopener,noreferrer')
                          }
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <Video className="h-4 w-4" />
                        Join Lesson
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* ------------------------------------------------------------------ */}
      {/* Past Lessons                                                          */}
      {/* ------------------------------------------------------------------ */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
            Past Lessons
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <BookingSkeleton />
          ) : pastBookings.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No completed lessons yet.
            </p>
          ) : (
            <ul className="divide-y">
              {pastBookings.map((booking) => {
                const startDate = parseISO(booking.slot.start_time)
                return (
                  <li key={booking.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <p className="font-medium">{booking.tutor?.full_name ?? 'Unknown Tutor'}</p>
                      <p className="text-sm text-muted-foreground">
                        {format(startDate, 'd MMMM yyyy')} &middot; {format(startDate, 'h:mm a')}
                      </p>
                    </div>
                    <Badge variant={statusVariant(booking.status)}>
                      {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                    </Badge>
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
