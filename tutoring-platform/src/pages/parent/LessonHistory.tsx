import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { Star, User, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Button } from '../../components/ui/button'
import { Badge } from '../../components/ui/badge'
import { Card, CardContent } from '../../components/ui/card'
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

const PAGE_SIZE = 10

const STATUS_OPTIONS: { label: string; value: string }[] = [
  { label: 'All Statuses', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Confirmed', value: 'confirmed' },
  { label: 'Completed', value: 'completed' },
  { label: 'Cancelled', value: 'cancelled' },
]

function statusVariant(status: string): 'default' | 'success' | 'destructive' | 'warning' | 'secondary' | 'outline' {
  switch (status) {
    case 'confirmed': return 'success'
    case 'completed': return 'secondary'
    case 'cancelled': return 'destructive'
    case 'pending': return 'warning'
    default: return 'outline'
  }
}

export default function LessonHistory() {
  const { user } = useAuthStore()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [children, setChildren] = useState<LinkedChild[]>([])
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const [loadingChildren, setLoadingChildren] = useState(true)

  const [bookings, setBookings] = useState<BookingWithDetails[]>([])
  const [loadingBookings, setLoadingBookings] = useState(false)
  const [reviewedBookingIds, setReviewedBookingIds] = useState<Set<string>>(new Set())

  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [page, setPage] = useState(1)

  // Fetch children
  useEffect(() => {
    if (!user) return
    const fetchChildren = async () => {
      setLoadingChildren(true)
      const { data: links } = await supabase
        .from('parent_student_links')
        .select('*')
        .eq('parent_id', user.id)

      if (!links || links.length === 0) {
        setLoadingChildren(false)
        return
      }

      const { data: profiles } = await supabase
        .from('profiles')
        .select('*')
        .in('id', links.map((l) => l.student_id))

      const linked: LinkedChild[] = links
        .map((link) => ({
          link,
          profile: profiles?.find((p) => p.id === link.student_id)!,
        }))
        .filter((c) => c.profile)

      setChildren(linked)
      if (linked.length > 0) setSelectedChildId(linked[0].profile.id)
      setLoadingChildren(false)
    }
    fetchChildren()
  }, [user])

  // Fetch bookings whenever selected child changes
  useEffect(() => {
    if (!selectedChildId) return
    const fetchBookings = async () => {
      setLoadingBookings(true)
      setPage(1)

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
        toast({ title: 'Error', description: 'Failed to load lesson history.', variant: 'destructive' })
        setLoadingBookings(false)
        return
      }

      const rows = (data ?? []) as BookingWithDetails[]
      setBookings(rows)

      // Find which completed bookings already have reviews
      const completedIds = rows.filter((b) => b.status === 'completed').map((b) => b.id)
      if (completedIds.length > 0) {
        const { data: reviews } = await supabase
          .from('reviews')
          .select('booking_id')
          .in('booking_id', completedIds)
        if (reviews) {
          setReviewedBookingIds(new Set(reviews.map((r) => r.booking_id)))
        }
      } else {
        setReviewedBookingIds(new Set())
      }

      setLoadingBookings(false)
    }
    fetchBookings()
  }, [selectedChildId])

  const filteredBookings = bookings.filter((b) =>
    statusFilter === 'all' ? true : b.status === statusFilter
  )

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE))
  const pagedBookings = filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleStatusFilter = (val: string) => {
    setStatusFilter(val)
    setPage(1)
  }

  const handleChildChange = (id: string) => {
    setSelectedChildId(id)
    setStatusFilter('all')
    setPage(1)
  }

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <h1 className="text-3xl font-bold mb-6">Lesson History</h1>

      {/* Child Switcher */}
      {loadingChildren ? (
        <div className="text-muted-foreground mb-6">Loading children...</div>
      ) : children.length === 0 ? (
        <div className="mb-6 p-4 rounded-md bg-yellow-50 border border-yellow-200 text-yellow-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          No linked children found.
        </div>
      ) : children.length > 1 ? (
        <div className="mb-6 flex items-center gap-3">
          <span className="text-sm font-medium text-muted-foreground flex items-center gap-1">
            <User className="h-4 w-4" /> Viewing:
          </span>
          <Select value={selectedChildId ?? ''} onValueChange={handleChildChange}>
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
          {/* Filters */}
          <div className="flex items-center gap-3 mb-4">
            <label className="text-sm font-medium text-muted-foreground">Filter by status:</label>
            <Select value={statusFilter} onValueChange={handleStatusFilter}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground ml-auto">
              {filteredBookings.length} record{filteredBookings.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Table */}
          {loadingBookings ? (
            <div className="text-muted-foreground py-8 text-center">Loading...</div>
          ) : filteredBookings.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground">
                No lessons found{statusFilter !== 'all' ? ` with status "${statusFilter}"` : ''}.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="rounded-lg border overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-muted text-muted-foreground text-left">
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Time</th>
                      <th className="px-4 py-3 font-medium">Tutor</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {pagedBookings.map((booking) => {
                      const canReview =
                        booking.status === 'completed' && !reviewedBookingIds.has(booking.id)
                      const alreadyReviewed =
                        booking.status === 'completed' && reviewedBookingIds.has(booking.id)
                      return (
                        <tr key={booking.id} className="bg-background hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 whitespace-nowrap">
                            {booking.slot
                              ? format(new Date(booking.slot.start_time), 'MMM d, yyyy')
                              : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                            {booking.slot
                              ? `${format(new Date(booking.slot.start_time), 'h:mm a')} – ${format(new Date(booking.slot.end_time), 'h:mm a')}`
                              : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span className="flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-muted-foreground" />
                              {booking.tutor?.full_name ?? 'Unknown'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={statusVariant(booking.status)}>
                              {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            {canReview && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex items-center gap-1 h-7 text-xs"
                                onClick={() => navigate(`/parent/review/${booking.id}`)}
                              >
                                <Star className="h-3 w-3 text-yellow-500" />
                                Leave Review
                              </Button>
                            )}
                            {alreadyReviewed && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Star className="h-3 w-3 text-yellow-400 fill-yellow-400" />
                                Reviewed
                              </span>
                            )}
                            {booking.status !== 'completed' && (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-4">
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
