import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Star, MessageSquare, AlertCircle, User } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Separator } from '../../components/ui/separator'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import type { Review, UserRole } from '../../types/database'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface ReviewWithParent extends Review {
  parent?: {
    id: string
    full_name: string
    avatar_url: string | null
    role: UserRole
    created_at: string
  }
}

function StarDisplay({ rating, size = 'md' }: { rating: number; size?: 'sm' | 'md' | 'lg' }) {
  const sizeClass = {
    sm: 'h-3.5 w-3.5',
    md: 'h-4 w-4',
    lg: 'h-6 w-6',
  }[size]

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            sizeClass,
            n <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/25'
          )}
        />
      ))}
    </div>
  )
}

function RatingBar({ rating, count, total }: { rating: number; count: number; total: number }) {
  const pct = total > 0 ? (count / total) * 100 : 0
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-4 text-right text-muted-foreground">{rating}</span>
      <Star className="h-3.5 w-3.5 shrink-0 fill-yellow-400 text-yellow-400" />
      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-yellow-400 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-6 text-muted-foreground text-xs">{count}</span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TutorReviews() {
  const { profile } = useAuthStore()
  const { toast } = useToast()

  const [reviews, setReviews] = useState<ReviewWithParent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (profile?.id) fetchReviews()
  }, [profile?.id])

  async function fetchReviews() {
    setLoading(true)
    const { data, error } = await supabase
      .from('reviews')
      .select(`*, parent:profiles!reviews_parent_id_fkey(*)`)
      .eq('tutor_id', profile!.id)
      .order('created_at', { ascending: false })

    if (error) {
      toast({ title: 'Error', description: 'Failed to load reviews.', variant: 'destructive' })
    } else {
      setReviews((data ?? []) as ReviewWithParent[])
    }
    setLoading(false)
  }

  // ---------------------------------------------------------------------------
  // Derived stats
  // ---------------------------------------------------------------------------

  const total = reviews.length
  const avgRating =
    total > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / total : 0

  // Count per star value
  const ratingCounts = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((r) => r.rating === star).length,
  }))

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm">Loading reviews…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">My Reviews</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Feedback from parents about your lessons.
        </p>
      </div>

      {/* Empty state */}
      {total === 0 ? (
        <Card>
          <CardContent className="py-16">
            <div className="flex flex-col items-center gap-3 text-muted-foreground">
              <MessageSquare className="h-12 w-12" />
              <p className="text-base font-medium">No reviews yet</p>
              <p className="text-sm text-center max-w-xs">
                Once parents leave reviews after completed lessons, they'll appear here.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Summary card */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col sm:flex-row gap-6">
                {/* Big average */}
                <div className="flex flex-col items-center justify-center sm:w-40 shrink-0 gap-1">
                  <span className="text-5xl font-bold tracking-tight">
                    {avgRating.toFixed(1)}
                  </span>
                  <StarDisplay rating={Math.round(avgRating)} size="lg" />
                  <span className="text-sm text-muted-foreground mt-1">
                    {total} {total === 1 ? 'review' : 'reviews'}
                  </span>
                </div>

                <div className="flex-1 hidden sm:block w-px bg-border" />

                {/* Rating breakdown */}
                <div className="flex-1 space-y-2 justify-center flex flex-col">
                  {ratingCounts.map(({ star, count }) => (
                    <RatingBar key={star} rating={star} count={count} total={total} />
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Review list */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                All Reviews
              </CardTitle>
              <CardDescription>Newest first</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-6">
                {reviews.map((review, idx) => (
                  <li key={review.id}>
                    {idx > 0 && <Separator className="mb-6" />}
                    <div className="space-y-2">
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          {/* Avatar placeholder */}
                          <div className="h-9 w-9 rounded-full bg-muted border flex items-center justify-center shrink-0 overflow-hidden">
                            {review.parent?.avatar_url ? (
                              <img
                                src={review.parent.avatar_url}
                                alt={review.parent.full_name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <User className="h-4 w-4 text-muted-foreground" />
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-sm leading-tight">
                              {review.parent?.full_name ?? 'Anonymous'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {format(parseISO(review.created_at), 'd MMM yyyy')}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          <StarDisplay rating={review.rating} size="sm" />
                          <Badge
                            variant={
                              review.rating >= 4
                                ? 'success'
                                : review.rating === 3
                                ? 'warning'
                                : 'destructive'
                            }
                            className="text-[10px] px-1.5 py-0"
                          >
                            {review.rating}/5
                          </Badge>
                        </div>
                      </div>

                      {/* Comment */}
                      {review.comment ? (
                        <p className="text-sm text-muted-foreground leading-relaxed pl-11">
                          "{review.comment}"
                        </p>
                      ) : (
                        <div className="flex items-center gap-1.5 pl-11 text-xs text-muted-foreground/60 italic">
                          <AlertCircle className="h-3 w-3" />
                          No written comment
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
