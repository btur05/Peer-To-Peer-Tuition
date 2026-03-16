import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { differenceInHours, format } from 'date-fns'
import { CalendarDays, Clock, User, Star, AlertCircle, UserPlus, Search, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Button } from '../../components/ui/button'
import { Badge } from '../../components/ui/badge'
import { Card, CardContent } from '../../components/ui/card'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import type { Booking, Profile, ParentStudentLink } from '../../types/database'

interface LinkedChild {
  link: ParentStudentLink
  profile: Profile
}

interface BookingWithDetails extends Booking {
  slot: {
    id: string
    tutor_id: string
    start_time: string
    end_time: string
    is_booked: boolean
    created_at: string
  }
  tutor: Profile
}

function statusVariant(status: string): 'default' | 'success' | 'destructive' | 'warning' | 'secondary' | 'outline' {
  switch (status) {
    case 'confirmed': return 'success'
    case 'completed': return 'secondary'
    case 'cancelled': return 'destructive'
    case 'pending': return 'warning'
    default: return 'outline'
  }
}

export default function ParentDashboard() {
  const { user } = useAuthStore()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [children, setChildren] = useState<LinkedChild[]>([])
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const [upcomingBookings, setUpcomingBookings] = useState<BookingWithDetails[]>([])
  const [pastBookings, setPastBookings] = useState<BookingWithDetails[]>([])
  const [reviewedBookingIds, setReviewedBookingIds] = useState<Set<string>>(new Set())
  const [loadingChildren, setLoadingChildren] = useState(true)
  const [loadingBookings, setLoadingBookings] = useState(false)
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
  const [bookingToCancel, setBookingToCancel] = useState<BookingWithDetails | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)

  // Link child dialog state
  const [linkDialogOpen, setLinkDialogOpen] = useState(false)
  const [linkSearch, setLinkSearch] = useState('')
  const [linkResult, setLinkResult] = useState<Profile | null>(null)
  const [linkSearching, setLinkSearching] = useState(false)
  const [linkSearchError, setLinkSearchError] = useState<string | null>(null)
  const [linkSending, setLinkSending] = useState(false)

  // Fetch linked children (accepted only)
  useEffect(() => {
    if (!user) return
    const fetchChildren = async () => {
      setLoadingChildren(true)
      const { data, error } = await supabase
        .from('parent_student_links')
        .select('*')
        .eq('parent_id', user.id)
        .eq('status', 'accepted')

      if (error) {
        toast({ title: 'Error', description: 'Failed to load children.', variant: 'destructive' })
        setLoadingChildren(false)
        return
      }

      if (!data || data.length === 0) {
        setLoadingChildren(false)
        return
      }

      const studentIds = data.map((l) => l.student_id)
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .in('id', studentIds)

      if (profilesError) {
        toast({ title: 'Error', description: 'Failed to load child profiles.', variant: 'destructive' })
        setLoadingChildren(false)
        return
      }

      const linked: LinkedChild[] = data.map((link) => ({
        link,
        profile: profiles!.find((p) => p.id === link.student_id)!,
      })).filter((c) => c.profile)

      setChildren(linked)
      if (linked.length > 0) {
        setSelectedChildId(linked[0].profile.id)
      }
      setLoadingChildren(false)
    }
    fetchChildren()
  }, [user])

  const handleSearchChild = async () => {
    if (!linkSearch.trim()) return
    setLinkSearching(true)
    setLinkResult(null)
    setLinkSearchError(null)

    const term = linkSearch.trim().toLowerCase()

    // Search by email or username (case-insensitive) — students only
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'student')
      .or(`email.ilike.${term},username.ilike.${term}`)
      .limit(1)
      .maybeSingle()

    setLinkSearching(false)

    if (error) {
      setLinkSearchError('Search failed. Please try again.')
      return
    }

    if (!data) {
      setLinkSearchError('No student account found with that email or username.')
      return
    }

    // Check if already linked (accepted or pending)
    const { data: existing } = await supabase
      .from('parent_student_links')
      .select('id, status')
      .eq('parent_id', user!.id)
      .eq('student_id', data.id)
      .maybeSingle()

    if (existing) {
      if (existing.status === 'accepted') {
        setLinkSearchError('This student is already linked to your account.')
      } else if (existing.status === 'pending') {
        setLinkSearchError('You already have a pending request for this student.')
      }
      return
    }

    setLinkResult(data)
  }

  const handleSendLinkRequest = async () => {
    if (!linkResult || !user) return
    setLinkSending(true)

    const { error } = await supabase
      .from('parent_student_links')
      .insert({ parent_id: user.id, student_id: linkResult.id, status: 'pending' })

    setLinkSending(false)

    if (error) {
      toast({ title: 'Error', description: 'Failed to send link request.', variant: 'destructive' })
      return
    }

    toast({
      title: 'Request sent',
      description: `A link request has been sent to ${linkResult.full_name}. They need to accept it from their dashboard.`,
    })
    setLinkDialogOpen(false)
    setLinkSearch('')
    setLinkResult(null)
    setLinkSearchError(null)
  }

  // Fetch bookings for selected child
  useEffect(() => {
    if (!selectedChildId) return
    const fetchBookings = async () => {
      setLoadingBookings(true)
      const { data, error } = await supabase
        .from('bookings')
        .select(`
          *,
          slot:availability_slots(*),
          tutor:profiles!bookings_tutor_id_fkey(*)
        `)
        .eq('student_id', selectedChildId)
        .order('created_at', { ascending: false })

      if (error) {
        toast({ title: 'Error', description: 'Failed to load bookings.', variant: 'destructive' })
        setLoadingBookings(false)
        return
      }

      const bookings = (data ?? []) as BookingWithDetails[]
      const now = new Date()

      const upcoming = bookings.filter(
        (b) => (b.status === 'confirmed' || b.status === 'pending') &&
          b.slot && new Date(b.slot.start_time) > now
      )
      const past = bookings.filter(
        (b) => b.status === 'completed' || b.status === 'cancelled' ||
          (b.slot && new Date(b.slot.start_time) <= now)
      )

      setUpcomingBookings(upcoming)
      setPastBookings(past)

      // Fetch existing reviews
      const completedIds = past.filter((b) => b.status === 'completed').map((b) => b.id)
      if (completedIds.length > 0) {
        const { data: reviews } = await supabase
          .from('reviews')
          .select('booking_id')
          .in('booking_id', completedIds)
        if (reviews) {
          setReviewedBookingIds(new Set(reviews.map((r) => r.booking_id)))
        }
      }

      setLoadingBookings(false)
    }
    fetchBookings()
  }, [selectedChildId])

  const openCancelDialog = (booking: BookingWithDetails) => {
    setCancelError(null)
    setBookingToCancel(booking)
    setCancelDialogOpen(true)
  }

  const handleCancel = async () => {
    if (!bookingToCancel) return

    const hoursUntil = differenceInHours(
      new Date(bookingToCancel.slot.start_time),
      new Date()
    )
    if (hoursUntil < 24) {
      setCancelError('Lessons cannot be cancelled within 24 hours of the start time.')
      return
    }

    setCancelling(true)
    const { error } = await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingToCancel.id)

    if (error) {
      toast({ title: 'Error', description: 'Failed to cancel lesson.', variant: 'destructive' })
      setCancelling(false)
      return
    }

    // Free the slot
    await supabase
      .from('availability_slots')
      .update({ is_booked: false })
      .eq('id', bookingToCancel.slot_id)

    toast({ title: 'Lesson cancelled', description: 'The lesson has been cancelled successfully.' })
    setUpcomingBookings((prev) => prev.filter((b) => b.id !== bookingToCancel.id))
    setCancelling(false)
    setCancelDialogOpen(false)
    setBookingToCancel(null)
  }

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold">Parent Dashboard</h1>
        <Button onClick={() => { setLinkDialogOpen(true); setLinkSearch(''); setLinkResult(null); setLinkSearchError(null) }} className="flex items-center gap-2">
          <UserPlus className="h-4 w-4" />
          Link a Child
        </Button>
      </div>

      {/* Child Switcher */}
      {loadingChildren ? (
        <div className="text-muted-foreground mb-6">Loading children...</div>
      ) : children.length === 0 ? (
        <div className="mb-6 p-4 rounded-md bg-yellow-50 border border-yellow-200 text-yellow-800 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-medium">No linked children yet</p>
            <p className="text-sm mt-0.5">Click <strong>Link a Child</strong> above to send a request to your child's student account.</p>
          </div>
        </div>
      ) : children.length > 1 ? (
        <div className="mb-6 flex items-center gap-3">
          <span className="text-sm font-medium text-muted-foreground flex items-center gap-1">
            <User className="h-4 w-4" /> Viewing:
          </span>
          <Select value={selectedChildId ?? ''} onValueChange={setSelectedChildId}>
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Select a child" />
            </SelectTrigger>
            <SelectContent>
              {children.map((c) => (
                <SelectItem key={c.profile.id} value={c.profile.id}>
                  {c.profile.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <div className="mb-6 flex items-center gap-2 text-muted-foreground">
          <User className="h-4 w-4" />
          <span className="font-medium text-foreground">{children[0]?.profile.full_name}</span>
        </div>
      )}

      {selectedChildId && (
        <>
          {/* Upcoming Lessons */}
          <section className="mb-8">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-primary" />
              Upcoming Lessons
            </h2>
            {loadingBookings ? (
              <div className="text-muted-foreground">Loading...</div>
            ) : upcomingBookings.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">
                  No upcoming lessons scheduled.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {upcomingBookings.map((booking) => (
                  <Card key={booking.id}>
                    <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 font-medium">
                          <User className="h-4 w-4 text-muted-foreground" />
                          {booking.tutor?.full_name ?? 'Unknown Tutor'}
                        </div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {booking.slot ? format(new Date(booking.slot.start_time), 'EEEE, MMMM d, yyyy') : '—'}
                        </div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          {booking.slot
                            ? `${format(new Date(booking.slot.start_time), 'h:mm a')} – ${format(new Date(booking.slot.end_time), 'h:mm a')}`
                            : '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant={statusVariant(booking.status)}>
                          {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                        </Badge>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive border-destructive hover:bg-destructive/10"
                          onClick={() => openCancelDialog(booking)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Past Lessons */}
          <section>
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Clock className="h-5 w-5 text-muted-foreground" />
              Past Lessons
            </h2>
            {loadingBookings ? (
              <div className="text-muted-foreground">Loading...</div>
            ) : pastBookings.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">
                  No past lessons yet.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {pastBookings.map((booking) => (
                  <Card key={booking.id}>
                    <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 font-medium">
                          <User className="h-4 w-4 text-muted-foreground" />
                          {booking.tutor?.full_name ?? 'Unknown Tutor'}
                        </div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {booking.slot ? format(new Date(booking.slot.start_time), 'EEEE, MMMM d, yyyy') : '—'}
                        </div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          {booking.slot
                            ? `${format(new Date(booking.slot.start_time), 'h:mm a')} – ${format(new Date(booking.slot.end_time), 'h:mm a')}`
                            : '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant={statusVariant(booking.status)}>
                          {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                        </Badge>
                        {booking.status === 'completed' && !reviewedBookingIds.has(booking.id) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex items-center gap-1"
                            onClick={() => navigate(`/parent/review/${booking.id}`)}
                          >
                            <Star className="h-3.5 w-3.5 text-yellow-500" />
                            Leave Review
                          </Button>
                        )}
                        {booking.status === 'completed' && reviewedBookingIds.has(booking.id) && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 text-yellow-400 fill-yellow-400" />
                            Reviewed
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Link a Child Dialog */}
      <Dialog open={linkDialogOpen} onOpenChange={(open) => { setLinkDialogOpen(open); if (!open) { setLinkSearch(''); setLinkResult(null); setLinkSearchError(null) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Link a Child Account</DialogTitle>
            <DialogDescription>
              Enter your child's email address or username. They will receive a confirmation request on their dashboard.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="link-search">Email or Username</Label>
              <div className="flex gap-2">
                <Input
                  id="link-search"
                  placeholder="e.g. jane@example.com or jane123"
                  value={linkSearch}
                  onChange={(e) => { setLinkSearch(e.target.value); setLinkResult(null); setLinkSearchError(null) }}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSearchChild() }}
                  disabled={linkSearching}
                />
                <Button variant="outline" onClick={handleSearchChild} disabled={linkSearching || !linkSearch.trim()} className="flex items-center gap-1.5 shrink-0">
                  <Search className="h-4 w-4" />
                  {linkSearching ? 'Searching...' : 'Search'}
                </Button>
              </div>
            </div>

            {linkSearchError && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <X className="h-4 w-4 shrink-0" />
                {linkSearchError}
              </div>
            )}

            {linkResult && (
              <div className="flex items-center gap-3 rounded-md border bg-muted/40 px-4 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-sm shrink-0">
                  {linkResult.full_name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-medium text-sm">{linkResult.full_name}</p>
                  {linkResult.username && (
                    <p className="text-xs text-muted-foreground">@{linkResult.username}</p>
                  )}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkDialogOpen(false)} disabled={linkSending}>
              Cancel
            </Button>
            <Button onClick={handleSendLinkRequest} disabled={!linkResult || linkSending}>
              {linkSending ? 'Sending...' : 'Send Link Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Confirmation Dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={(open) => { setCancelDialogOpen(open); if (!open) setCancelError(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Lesson</DialogTitle>
            <DialogDescription>
              Are you sure you want to cancel this lesson?
              {bookingToCancel?.slot && (
                <span className="block mt-1 font-medium text-foreground">
                  {format(new Date(bookingToCancel.slot.start_time), 'EEEE, MMMM d, yyyy')} at{' '}
                  {format(new Date(bookingToCancel.slot.start_time), 'h:mm a')}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          {cancelError && (
            <div className="flex items-start gap-2 p-3 rounded-md bg-destructive/10 text-destructive text-sm">
              <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              {cancelError}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setCancelDialogOpen(false); setCancelError(null) }} disabled={cancelling}>
              Keep Lesson
            </Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelling}>
              {cancelling ? 'Cancelling...' : 'Yes, Cancel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
