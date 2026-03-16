import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { Star, User, CalendarDays, Clock, ArrowLeft, CheckCircle2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Textarea } from '../../components/ui/textarea'
import { Label } from '../../components/ui/label'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import type { Booking, Profile } from '../../types/database'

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

function StarRating({
  value,
  onChange,
}: {
  value: number
  onChange: (rating: number) => void
}) {
  const [hovered, setHovered] = useState(0)
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Star rating">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= (hovered || value)
        return (
          <button
            key={star}
            type="button"
            aria-label={`${star} star${star !== 1 ? 's' : ''}`}
            onClick={() => onChange(star)}
            onMouseEnter={() => setHovered(star)}
            onMouseLeave={() => setHovered(0)}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
          >
            <Star
              className={cn(
                'h-8 w-8 transition-colors',
                filled
                  ? 'text-yellow-400 fill-yellow-400'
                  : 'text-muted-foreground/40 hover:text-yellow-300'
              )}
            />
          </button>
        )
      })}
      {value > 0 && (
        <span className="ml-2 text-sm font-medium text-muted-foreground">
          {['', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent'][value]}
        </span>
      )}
    </div>
  )
}

export default function LeaveReview() {
  const { bookingId } = useParams<{ bookingId: string }>()
  const { user } = useAuthStore()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [booking, setBooking] = useState<BookingWithDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [alreadyReviewed, setAlreadyReviewed] = useState(false)

  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [ratingError, setRatingError] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!bookingId || !user) return
    const fetchBooking = async () => {
      setLoading(true)

      const { data, error } = await supabase
        .from('bookings')
        .select(`
          *,
          slot:availability_slots(*),
          tutor:profiles!bookings_tutor_id_fkey(*)
        `)
        .eq('id', bookingId)
        .single()

      if (error || !data) {
        setNotFound(true)
        setLoading(false)
        return
      }

      const b = data as BookingWithDetails

      // Verify the booking belongs to this parent's child
      if (b.booked_by_parent_id !== user.id) {
        setNotFound(true)
        setLoading(false)
        return
      }

      if (b.status !== 'completed') {
        setNotFound(true)
        setLoading(false)
        return
      }

      setBooking(b)

      // Check if a review already exists
      const { data: existingReview } = await supabase
        .from('reviews')
        .select('id')
        .eq('booking_id', bookingId)
        .single()

      if (existingReview) {
        setAlreadyReviewed(true)
      }

      setLoading(false)
    }
    fetchBooking()
  }, [bookingId, user])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (rating === 0) {
      setRatingError(true)
      return
    }
    setRatingError(false)

    if (!booking || !user) return
    setSubmitting(true)

    const { error } = await supabase.from('reviews').insert({
      tutor_id: booking.tutor_id,
      parent_id: user.id,
      booking_id: booking.id,
      rating,
      comment: comment.trim() || null,
    })

    if (error) {
      toast({ title: 'Error', description: 'Failed to submit review. Please try again.', variant: 'destructive' })
      setSubmitting(false)
      return
    }

    setSubmitted(true)
    toast({ title: 'Review submitted!', description: 'Thank you for your feedback.' })
    setSubmitting(false)
  }

  if (loading) {
    return (
      <div className="container mx-auto max-w-lg py-16 px-4 text-center text-muted-foreground">
        Loading...
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="container mx-auto max-w-lg py-16 px-4 text-center">
        <p className="text-muted-foreground mb-4">This lesson could not be found or is not eligible for a review.</p>
        <Button variant="outline" onClick={() => navigate('/parent/history')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to History
        </Button>
      </div>
    )
  }

  if (submitted) {
    return (
      <div className="container mx-auto max-w-lg py-16 px-4 text-center">
        <CheckCircle2 className="h-16 w-16 text-green-500 mx-auto mb-4" />
        <h2 className="text-2xl font-bold mb-2">Review Submitted!</h2>
        <p className="text-muted-foreground mb-6">Thank you for your feedback.</p>
        <Button onClick={() => navigate('/parent/history')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Lesson History
        </Button>
      </div>
    )
  }

  if (alreadyReviewed) {
    return (
      <div className="container mx-auto max-w-lg py-16 px-4 text-center">
        <Star className="h-16 w-16 text-yellow-400 fill-yellow-400 mx-auto mb-4" />
        <h2 className="text-2xl font-bold mb-2">Already Reviewed</h2>
        <p className="text-muted-foreground mb-6">You have already left a review for this lesson.</p>
        <Button variant="outline" onClick={() => navigate('/parent/history')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to History
        </Button>
      </div>
    )
  }

  return (
    <div className="container mx-auto max-w-lg py-8 px-4">
      <Button variant="ghost" size="sm" className="mb-4" onClick={() => navigate('/parent/history')}>
        <ArrowLeft className="h-4 w-4 mr-1" />
        Back to History
      </Button>

      <h1 className="text-2xl font-bold mb-6">Leave a Review</h1>

      {/* Lesson Details Card */}
      {booking && (
        <Card className="mb-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-muted-foreground font-medium">Lesson Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="font-semibold">{booking.tutor?.full_name ?? 'Unknown Tutor'}</span>
            </div>
            {booking.slot && (
              <>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {format(new Date(booking.slot.start_time), 'EEEE, MMMM d, yyyy')}
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  {format(new Date(booking.slot.start_time), 'h:mm a')} –{' '}
                  {format(new Date(booking.slot.end_time), 'h:mm a')}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Review Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Star Rating */}
        <div className="space-y-2">
          <Label className="text-sm font-medium">
            Rating <span className="text-destructive">*</span>
          </Label>
          <StarRating
            value={rating}
            onChange={(r) => {
              setRating(r)
              setRatingError(false)
            }}
          />
          {ratingError && (
            <p className="text-sm text-destructive">Please select a rating before submitting.</p>
          )}
        </div>

        {/* Written Review */}
        <div className="space-y-2">
          <Label htmlFor="comment" className="text-sm font-medium">
            Written Review <span className="text-muted-foreground text-xs">(optional)</span>
          </Label>
          <Textarea
            id="comment"
            placeholder="Share your experience with this tutor..."
            rows={4}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            className="resize-none"
          />
          <p className="text-xs text-muted-foreground text-right">{comment.length}/1000</p>
        </div>

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Submitting...' : 'Submit Review'}
        </Button>
      </form>
    </div>
  )
}
