import { useEffect, useState, useCallback, useRef } from 'react'
import { format, differenceInHours, parseISO, isPast } from 'date-fns'
import {
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Ban,
  Video,
  Upload,
  Link2,
  ExternalLink,
  FileVideo,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card'
import { Button } from '../../components/ui/button'
import { Badge } from '../../components/ui/badge'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs'
import { Separator } from '../../components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import type { Booking, BookingStatus, UserRole } from '../../types/database'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

const STATUS_BADGE_VARIANTS: Record<
  BookingStatus,
  'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning'
> = {
  pending: 'warning',
  confirmed: 'success',
  completed: 'secondary',
  cancelled: 'destructive',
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
  student: { id: string; full_name: string; avatar_url: string | null; role: UserRole; created_at: string }
  parent?: { id: string; full_name: string; avatar_url: string | null; role: UserRole; created_at: string }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isValidTeamsUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname.includes('teams.microsoft.com') ||
        parsed.hostname.includes('teams.live.com') ||
        parsed.hostname.includes('zoom.us') ||        // accept Zoom too
        parsed.hostname.includes('meet.google.com'))  // accept Google Meet too
    )
  } catch {
    return false
  }
}

// A lesson is "past" if its slot start time has passed and status is confirmed/completed
function lessonIsPast(booking: BookingWithDetails): boolean {
  if (!booking.slot) return false
  return isPast(parseISO(booking.slot.start_time))
}

function needsRecording(booking: BookingWithDetails): boolean {
  return (
    (booking.status === 'completed' || (booking.status === 'confirmed' && lessonIsPast(booking))) &&
    !booking.recording_url
  )
}

// ---------------------------------------------------------------------------
// Booking card
// ---------------------------------------------------------------------------

interface BookingCardProps {
  booking: BookingWithDetails
  actionLoading: string | null
  onAccept?: (b: BookingWithDetails) => void
  onDecline?: (b: BookingWithDetails) => void
  onCancel?: (b: BookingWithDetails) => void
  onSubmitRecording?: (b: BookingWithDetails) => void
}

function BookingCard({ booking, actionLoading, onAccept, onDecline, onCancel, onSubmitRecording }: BookingCardProps) {
  const isActing = actionLoading === booking.id
  const startTime = booking.slot ? parseISO(booking.slot.start_time) : null
  const endTime = booking.slot ? parseISO(booking.slot.end_time) : null

  const canCancel =
    booking.status === 'confirmed' &&
    startTime !== null &&
    differenceInHours(startTime, new Date()) > 24

  const cancelBlocked =
    booking.status === 'confirmed' &&
    startTime !== null &&
    differenceInHours(startTime, new Date()) <= 24

  const pastNeedsRecording = needsRecording(booking)

  return (
    <div className={cn('rounded-lg border p-4 space-y-3', pastNeedsRecording && 'border-amber-300 bg-amber-50/40')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-medium">{booking.student?.full_name ?? 'Unknown Student'}</p>
            {booking.parent && (
              <span className="text-xs text-muted-foreground">
                (booked by {booking.parent.full_name})
              </span>
            )}
            <Badge variant={STATUS_BADGE_VARIANTS[booking.status]}>
              {STATUS_LABELS[booking.status]}
            </Badge>
          </div>
          {startTime && endTime && (
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              {format(startTime, 'EEE, d MMM yyyy • HH:mm')} – {format(endTime, 'HH:mm')}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Booked on {format(parseISO(booking.created_at), 'd MMM yyyy')}
          </p>

          {/* Teams link */}
          {booking.lesson_url && (
            <a
              href={booking.lesson_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline mt-0.5"
            >
              <Video className="h-3 w-3" />
              Join Meeting
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {/* Recording link */}
          {booking.recording_url && (
            <a
              href={booking.recording_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:underline mt-0.5"
            >
              <FileVideo className="h-3 w-3" />
              View Recording
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {/* Recording required banner */}
      {pastNeedsRecording && onSubmitRecording && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2">
          <div className="flex items-center gap-2 text-amber-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="text-xs font-medium">Recording required — please submit a link to the lesson recording.</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="shrink-0 gap-1.5 border-amber-400 text-amber-800 hover:bg-amber-100 text-xs h-7"
            onClick={() => onSubmitRecording(booking)}
            disabled={isActing}
          >
            <Upload className="h-3.5 w-3.5" />
            Submit
          </Button>
        </div>
      )}

      {/* Accept / Decline */}
      {booking.status === 'pending' && (onAccept || onDecline) && (
        <div className="flex items-center gap-2">
          {onAccept && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-green-600 border-green-300 hover:bg-green-50"
              disabled={isActing}
              onClick={() => onAccept(booking)}
            >
              <CheckCircle className="h-4 w-4" />
              Accept
            </Button>
          )}
          {onDecline && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
              disabled={isActing}
              onClick={() => onDecline(booking)}
            >
              <XCircle className="h-4 w-4" />
              Decline
            </Button>
          )}
        </div>
      )}

      {/* Cancel */}
      {booking.status === 'confirmed' && onCancel && (
        <div className="flex items-center gap-3">
          {canCancel ? (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
              disabled={isActing}
              onClick={() => onCancel(booking)}
            >
              <Ban className="h-4 w-4" />
              Cancel Lesson
            </Button>
          ) : cancelBlocked ? (
            <div className="flex items-center gap-2 text-xs text-destructive">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              Cannot cancel within 24 hours of the lesson.
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-muted-foreground">
      <AlertCircle className="h-8 w-8" />
      <p className="text-sm">No {label} bookings.</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function TutorBookings() {
  const { profile } = useAuthStore()
  const { toast } = useToast()

  const [bookings, setBookings] = useState<BookingWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  // Teams link dialog (shown when accepting a booking)
  const [teamsDialogOpen, setTeamsDialogOpen] = useState(false)
  const [pendingAcceptBooking, setPendingAcceptBooking] = useState<BookingWithDetails | null>(null)
  const [teamsLink, setTeamsLink] = useState('')
  const [teamsLinkError, setTeamsLinkError] = useState('')

  // Recording dialog
  const [recordingDialogOpen, setRecordingDialogOpen] = useState(false)
  const [recordingTarget, setRecordingTarget] = useState<BookingWithDetails | null>(null)
  const [recordingUrl, setRecordingUrl] = useState('')
  const [recordingFile, setRecordingFile] = useState<File | null>(null)
  const [recordingError, setRecordingError] = useState('')
  const [recordingSubmitting, setRecordingSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchBookings = useCallback(async () => {
    if (!profile?.id) return
    setLoading(true)
    const { data, error } = await supabase
      .from('bookings')
      .select(`
        *,
        slot:availability_slots(*),
        student:profiles!bookings_student_id_fkey(*),
        parent:profiles!bookings_booked_by_parent_id_fkey(*)
      `)
      .eq('tutor_id', profile.id)
      .order('created_at', { ascending: false })

    if (error) {
      toast({ title: 'Error', description: 'Failed to load bookings.', variant: 'destructive' })
    } else {
      setBookings((data ?? []) as BookingWithDetails[])
    }
    setLoading(false)
  }, [profile?.id])

  useEffect(() => {
    fetchBookings()
  }, [fetchBookings])

  // ---------------------------------------------------------------------------
  // Accept — open Teams link dialog first
  // ---------------------------------------------------------------------------

  function openAcceptDialog(booking: BookingWithDetails) {
    setPendingAcceptBooking(booking)
    setTeamsLink('')
    setTeamsLinkError('')
    setTeamsDialogOpen(true)
  }

  async function confirmAccept() {
    if (!pendingAcceptBooking || !profile) return

    const trimmedLink = teamsLink.trim()
    if (!trimmedLink) {
      setTeamsLinkError('Please enter your meeting link.')
      return
    }
    if (!isValidTeamsUrl(trimmedLink)) {
      setTeamsLinkError('Please enter a valid Teams, Zoom, or Google Meet link (must start with https://).')
      return
    }

    setTeamsDialogOpen(false)
    setActionLoading(pendingAcceptBooking.id)

    try {
      const { error } = await supabase
        .from('bookings')
        .update({
          status: 'confirmed',
          lesson_url: trimmedLink,
          updated_at: new Date().toISOString(),
        })
        .eq('id', pendingAcceptBooking.id)
      if (error) throw error

      // Ensure a group chat exists for tutor + student (+ parent if any).
      // Fire-and-forget: don't block the UI if this fails.
      supabase.rpc('ensure_group_chat_for_booking', {
        p_booking_id: pendingAcceptBooking.id,
        p_student_id: pendingAcceptBooking.student_id,
        p_tutor_id: profile.id,
        p_parent_id: pendingAcceptBooking.booked_by_parent_id ?? null,
      })

      await supabase.from('admin_logs').insert({
        actor_id: profile.id,
        action: 'booking_accepted',
        target_id: pendingAcceptBooking.id,
        metadata: { tutor_id: profile.id, student_id: pendingAcceptBooking.student_id, meeting_url: trimmedLink },
      })

      toast({ title: 'Booking accepted', description: 'The lesson is confirmed and the meeting link has been sent via chat.' })
      await fetchBookings()
    } catch {
      toast({ title: 'Error', description: 'Failed to accept booking.', variant: 'destructive' })
    } finally {
      setActionLoading(null)
      setPendingAcceptBooking(null)
    }
  }

  // ---------------------------------------------------------------------------
  // Decline
  // ---------------------------------------------------------------------------

  async function handleDecline(booking: BookingWithDetails) {
    setActionLoading(booking.id)
    try {
      const { error } = await supabase
        .from('bookings')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', booking.id)
      if (error) throw error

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

      toast({ title: 'Booking declined' })
      await fetchBookings()
    } catch {
      toast({ title: 'Error', description: 'Failed to decline booking.', variant: 'destructive' })
    } finally {
      setActionLoading(null)
    }
  }

  // ---------------------------------------------------------------------------
  // Cancel
  // ---------------------------------------------------------------------------

  async function handleCancel(booking: BookingWithDetails) {
    if (booking.slot) {
      const hoursUntil = differenceInHours(parseISO(booking.slot.start_time), new Date())
      if (hoursUntil <= 24) {
        toast({
          title: 'Cannot cancel',
          description: 'Lessons cannot be cancelled within 24 hours of the start time.',
          variant: 'destructive',
        })
        return
      }
    }

    setActionLoading(booking.id)
    try {
      const { error } = await supabase
        .from('bookings')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', booking.id)
      if (error) throw error

      await supabase
        .from('availability_slots')
        .update({ is_booked: false })
        .eq('id', booking.slot_id)

      await supabase.from('admin_logs').insert({
        actor_id: profile!.id,
        action: 'booking_cancelled_by_tutor',
        target_id: booking.id,
        metadata: { tutor_id: profile!.id, student_id: booking.student_id },
      })

      toast({ title: 'Lesson cancelled' })
      await fetchBookings()
    } catch {
      toast({ title: 'Error', description: 'Failed to cancel lesson.', variant: 'destructive' })
    } finally {
      setActionLoading(null)
    }
  }

  // ---------------------------------------------------------------------------
  // Recording submission
  // ---------------------------------------------------------------------------

  function openRecordingDialog(booking: BookingWithDetails) {
    setRecordingTarget(booking)
    setRecordingUrl(booking.recording_url ?? '')
    setRecordingFile(null)
    setRecordingError('')
    setRecordingDialogOpen(true)
  }

  async function handleSubmitRecording() {
    if (!recordingTarget || !profile) return
    setRecordingError('')

    let finalUrl = recordingUrl.trim()

    // If a file was selected, upload it first
    if (recordingFile) {
      setRecordingSubmitting(true)
      const ext = recordingFile.name.split('.').pop()
      const filePath = `${profile.id}/${recordingTarget.id}-${Date.now()}.${ext}`

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('recordings')
        .upload(filePath, recordingFile, { upsert: true })

      if (uploadError || !uploadData) {
        setRecordingError('File upload failed. Please try a link instead.')
        setRecordingSubmitting(false)
        return
      }

      const { data: urlData } = supabase.storage.from('recordings').getPublicUrl(uploadData.path)
      finalUrl = urlData.publicUrl
    }

    if (!finalUrl) {
      setRecordingError('Please provide a recording link or upload a file.')
      setRecordingSubmitting(false)
      return
    }

    try {
      // Validate URL if it's not a storage upload
      if (!recordingFile) {
        new URL(finalUrl) // throws if invalid
      }
    } catch {
      setRecordingError('Please enter a valid URL (e.g. https://...).')
      setRecordingSubmitting(false)
      return
    }

    setRecordingSubmitting(true)
    const { error } = await supabase
      .from('bookings')
      .update({ recording_url: finalUrl, updated_at: new Date().toISOString() })
      .eq('id', recordingTarget.id)

    setRecordingSubmitting(false)

    if (error) {
      setRecordingError('Failed to save recording. Please try again.')
      return
    }

    toast({ title: 'Recording submitted', description: 'The recording link has been saved for this lesson.' })
    setRecordingDialogOpen(false)
    setRecordingTarget(null)
    setRecordingUrl('')
    setRecordingFile(null)
    await fetchBookings()
  }

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

  const pending = bookings.filter((b) => b.status === 'pending')
  const confirmed = bookings.filter((b) => b.status === 'confirmed')
  const completed = bookings.filter((b) => b.status === 'completed')
  const cancelled = bookings.filter((b) => b.status === 'cancelled')

  // All lessons that need a recording submitted
  const recordingsDue = bookings.filter(needsRecording)

  function tabLabel(label: string, count: number) {
    return (
      <span className="flex items-center gap-1.5">
        {label}
        {count > 0 && (
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs font-medium leading-none">
            {count}
          </span>
        )}
      </span>
    )
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm">Loading bookings…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">My Bookings</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Manage your lessons. Share your Teams/Zoom/Meet link when accepting, and submit recordings after each lesson.
        </p>
      </div>

      {/* Outstanding recordings banner */}
      {recordingsDue.length > 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3">
          <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-amber-800">
              {recordingsDue.length} lesson recording{recordingsDue.length !== 1 ? 's' : ''} outstanding
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              All lessons must have a recording submitted. See highlighted lessons below.
            </p>
          </div>
        </div>
      )}

      {/* Summary row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Pending', count: pending.length, color: 'text-yellow-600 bg-yellow-50' },
          { label: 'Confirmed', count: confirmed.length, color: 'text-green-600 bg-green-50' },
          { label: 'Completed', count: completed.length, color: 'text-blue-600 bg-blue-50' },
          { label: 'Cancelled', count: cancelled.length, color: 'text-red-600 bg-red-50' },
        ].map(({ label, count, color }) => (
          <Card key={label}>
            <CardContent className="pt-4 pb-3">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className={cn('text-2xl font-bold mt-0.5', color.split(' ')[0])}>{count}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="pending">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="pending">{tabLabel('Pending', pending.length)}</TabsTrigger>
          <TabsTrigger value="confirmed">{tabLabel('Confirmed', confirmed.length)}</TabsTrigger>
          <TabsTrigger value="completed">{tabLabel('Completed', completed.length)}</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
        </TabsList>

        {/* Pending */}
        <TabsContent value="pending">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="h-4 w-4 text-yellow-500" />
                Pending Requests
              </CardTitle>
              <CardDescription>
                When you accept a booking you will be asked to provide your meeting link (Teams, Zoom, or Google Meet).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {pending.length === 0 ? <EmptyState label="pending" /> : (
                <div className="space-y-3">
                  {pending.map((b, idx) => (
                    <div key={b.id}>
                      {idx > 0 && <Separator className="my-3" />}
                      <BookingCard
                        booking={b}
                        actionLoading={actionLoading}
                        onAccept={openAcceptDialog}
                        onDecline={handleDecline}
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Confirmed */}
        <TabsContent value="confirmed">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-500" />
                Confirmed Lessons
              </CardTitle>
              <CardDescription>
                After each lesson ends, submit the recording link. Cancellation is blocked within 24 hours.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {confirmed.length === 0 ? <EmptyState label="confirmed" /> : (
                <div className="space-y-3">
                  {confirmed.map((b, idx) => (
                    <div key={b.id}>
                      {idx > 0 && <Separator className="my-3" />}
                      <BookingCard
                        booking={b}
                        actionLoading={actionLoading}
                        onCancel={handleCancel}
                        onSubmitRecording={needsRecording(b) ? openRecordingDialog : undefined}
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Completed */}
        <TabsContent value="completed">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Completed Lessons</CardTitle>
              <CardDescription>Submit recordings for any lessons that still need one.</CardDescription>
            </CardHeader>
            <CardContent>
              {completed.length === 0 ? <EmptyState label="completed" /> : (
                <div className="space-y-3">
                  {completed.map((b, idx) => (
                    <div key={b.id}>
                      {idx > 0 && <Separator className="my-3" />}
                      <BookingCard
                        booking={b}
                        actionLoading={actionLoading}
                        onSubmitRecording={openRecordingDialog}
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Cancelled */}
        <TabsContent value="cancelled">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cancelled Bookings</CardTitle>
              <CardDescription>Bookings that were declined or cancelled.</CardDescription>
            </CardHeader>
            <CardContent>
              {cancelled.length === 0 ? <EmptyState label="cancelled" /> : (
                <div className="space-y-3">
                  {cancelled.map((b, idx) => (
                    <div key={b.id}>
                      {idx > 0 && <Separator className="my-3" />}
                      <BookingCard booking={b} actionLoading={actionLoading} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ------------------------------------------------------------------ */}
      {/* Accept → Teams link dialog                                          */}
      {/* ------------------------------------------------------------------ */}
      <Dialog open={teamsDialogOpen} onOpenChange={(open) => { if (!open) { setTeamsDialogOpen(false); setPendingAcceptBooking(null) } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="h-5 w-5 text-primary" />
              Add Meeting Link
            </DialogTitle>
            <DialogDescription>
              Before confirming, enter your meeting link. The student will use this to join the lesson.
              {pendingAcceptBooking?.slot && (
                <span className="block mt-1 font-medium text-foreground">
                  {format(parseISO(pendingAcceptBooking.slot.start_time), 'EEEE, d MMMM yyyy')} at{' '}
                  {format(parseISO(pendingAcceptBooking.slot.start_time), 'h:mm a')}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="teams-link" className="flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5" />
                Meeting Link
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="teams-link"
                type="url"
                placeholder="https://teams.microsoft.com/l/meetup-join/..."
                value={teamsLink}
                onChange={(e) => { setTeamsLink(e.target.value); setTeamsLinkError('') }}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmAccept() }}
                className={teamsLinkError ? 'border-destructive' : ''}
              />
              {teamsLinkError && (
                <p className="text-xs text-destructive">{teamsLinkError}</p>
              )}
              <p className="text-xs text-muted-foreground">
                Accepts Microsoft Teams, Zoom, or Google Meet links.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setTeamsDialogOpen(false); setPendingAcceptBooking(null) }}>
              Cancel
            </Button>
            <Button onClick={confirmAccept} disabled={actionLoading !== null} className="gap-1.5">
              <CheckCircle className="h-4 w-4" />
              Confirm Booking
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Recording submission dialog                                          */}
      {/* ------------------------------------------------------------------ */}
      <Dialog open={recordingDialogOpen} onOpenChange={(open) => { if (!open) { setRecordingDialogOpen(false); setRecordingTarget(null); setRecordingFile(null); setRecordingError('') } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileVideo className="h-5 w-5 text-primary" />
              Submit Lesson Recording
            </DialogTitle>
            <DialogDescription>
              {recordingTarget?.slot && (
                <>
                  Lesson on{' '}
                  <strong>{format(parseISO(recordingTarget.slot.start_time), 'EEEE, d MMMM yyyy')}</strong>
                  {' '}with{' '}
                  <strong>{recordingTarget.student?.full_name}</strong>.
                </>
              )}
              <span className="block mt-1">
                Paste a link to the recording (e.g. from OneDrive, SharePoint, or Google Drive) or upload a file directly.
              </span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {/* URL input */}
            <div className="space-y-1.5">
              <Label htmlFor="recording-url" className="flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5" />
                Recording Link
              </Label>
              <Input
                id="recording-url"
                type="url"
                placeholder="https://..."
                value={recordingUrl}
                onChange={(e) => { setRecordingUrl(e.target.value); setRecordingFile(null); setRecordingError('') }}
                disabled={!!recordingFile}
              />
              <p className="text-xs text-muted-foreground">
                Microsoft Teams recordings auto-save to your OneDrive — paste the share link here.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Separator className="flex-1" />
              <span className="text-xs text-muted-foreground">or</span>
              <Separator className="flex-1" />
            </div>

            {/* File upload */}
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5" />
                Upload File
              </Label>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,.mp4,.mov,.avi,.mkv,.webm"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  setRecordingFile(file)
                  if (file) { setRecordingUrl(''); setRecordingError('') }
                }}
              />
              {recordingFile ? (
                <div className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                  <FileVideo className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="truncate flex-1">{recordingFile.name}</span>
                  <button
                    type="button"
                    onClick={() => { setRecordingFile(null); if (fileInputRef.current) fileInputRef.current.value = '' }}
                    className="text-muted-foreground hover:text-destructive text-xs shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 w-full"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={!!recordingUrl.trim()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose Video File
                </Button>
              )}
              <p className="text-xs text-muted-foreground">MP4, MOV, WebM etc. Large files may take a moment.</p>
            </div>

            {recordingError && (
              <p className="text-xs text-destructive">{recordingError}</p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setRecordingDialogOpen(false); setRecordingTarget(null); setRecordingFile(null) }} disabled={recordingSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleSubmitRecording} disabled={recordingSubmitting || (!recordingUrl.trim() && !recordingFile)} className="gap-1.5">
              {recordingSubmitting ? (
                <><div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" /> Submitting…</>
              ) : (
                <><FileVideo className="h-3.5 w-3.5" /> Submit Recording</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
