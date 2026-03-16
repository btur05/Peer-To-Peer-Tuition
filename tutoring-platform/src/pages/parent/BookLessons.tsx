import { useEffect, useState, useMemo } from 'react'
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  addMonths,
  subMonths,
  isBefore,
  startOfDay,
} from 'date-fns'
import {
  ChevronLeft,
  ChevronRight,
  User,
  Star,
  CheckCircle2,
  CircleDot,
  AlertCircle,
  CreditCard,
  MessageSquare,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Button } from '../../components/ui/button'
import { Badge } from '../../components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import type { TutorProfile, Profile, AvailabilitySlot, ParentStudentLink } from '../../types/database'

interface TutorWithProfile extends TutorProfile {
  profile: Profile
  avgRating: number | null
  reviewCount: number
}

interface SlotsByDay {
  [dayKey: string]: AvailabilitySlot[]
}

interface LinkedChild {
  link: ParentStudentLink
  profile: Profile
}

const STEPS = ['Select Tutor', 'Choose Slots', 'Confirm Booking']

function StepIndicator({ currentStep }: { currentStep: number }) {
  return (
    <div className="flex items-center mb-8">
      {STEPS.map((label, idx) => {
        const stepNum = idx + 1
        const active = stepNum === currentStep
        const done = stepNum < currentStep
        return (
          <div key={label} className="flex items-center">
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  'h-8 w-8 rounded-full flex items-center justify-center text-sm font-semibold border-2 transition-colors',
                  done && 'bg-primary border-primary text-primary-foreground',
                  active && 'border-primary text-primary bg-primary/10',
                  !done && !active && 'border-muted-foreground text-muted-foreground bg-background'
                )}
              >
                {done ? <CheckCircle2 className="h-4 w-4" /> : stepNum}
              </div>
              <span
                className={cn(
                  'text-xs mt-1 font-medium',
                  active ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                {label}
              </span>
            </div>
            {idx < STEPS.length - 1 && (
              <div className={cn('h-0.5 w-16 mx-2 mb-4', done ? 'bg-primary' : 'bg-muted')} />
            )}
          </div>
        )
      })}
    </div>
  )
}

export default function BookLessons() {
  const { user } = useAuthStore()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [step, setStep] = useState(1)
  const [tutors, setTutors] = useState<TutorWithProfile[]>([])
  const [previousTutorIds, setPreviousTutorIds] = useState<Set<string>>(new Set())
  const [loadingTutors, setLoadingTutors] = useState(true)
  const [selectedTutor, setSelectedTutor] = useState<TutorWithProfile | null>(null)
  const [currentMonth, setCurrentMonth] = useState<Date>(startOfMonth(new Date()))
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [selectedSlotIds, setSelectedSlotIds] = useState<Set<string>>(new Set())
  const [children, setChildren] = useState<LinkedChild[]>([])
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const [loadingChildren, setLoadingChildren] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  // Fetch tutors + previously booked tutor IDs for this parent
  useEffect(() => {
    if (!user) return
    const fetchTutors = async () => {
      setLoadingTutors(true)

      const [tutorRes, reviewsRes, prevRes] = await Promise.all([
        supabase
          .from('tutor_profiles')
          .select('*, profile:profiles(*)')
          .eq('is_verified', true)
          .eq('is_active', true),
        supabase
          .from('reviews')
          .select('tutor_id, rating'),
        supabase
          .from('bookings')
          .select('tutor_id')
          .eq('booked_by_parent_id', user.id)
          .not('status', 'eq', 'cancelled'),
      ])

      if (tutorRes.error || !tutorRes.data) {
        toast({ title: 'Error', description: 'Failed to load tutors.', variant: 'destructive' })
        setLoadingTutors(false)
        return
      }

      const prevIds = new Set<string>(prevRes.data?.map((b) => b.tutor_id) ?? [])
      setPreviousTutorIds(prevIds)

      const ratingMap: Record<string, { sum: number; count: number }> = {}
      if (reviewsRes.data) {
        for (const r of reviewsRes.data) {
          if (!ratingMap[r.tutor_id]) ratingMap[r.tutor_id] = { sum: 0, count: 0 }
          ratingMap[r.tutor_id].sum += r.rating
          ratingMap[r.tutor_id].count += 1
        }
      }

      const enriched: TutorWithProfile[] = tutorRes.data
        .filter((t) => t.profile)
        .map((t) => {
          const rm = ratingMap[t.user_id]
          return {
            ...t,
            profile: t.profile as Profile,
            avgRating: rm ? Math.round((rm.sum / rm.count) * 10) / 10 : null,
            reviewCount: rm ? rm.count : 0,
          }
        })
        // Sort: previously booked tutors first
        .sort((a, b) => {
          const aPrev = prevIds.has(a.user_id) ? 0 : 1
          const bPrev = prevIds.has(b.user_id) ? 0 : 1
          return aPrev - bPrev
        })

      setTutors(enriched)
      setLoadingTutors(false)
    }
    fetchTutors()
  }, [user])

  // Fetch children
  useEffect(() => {
    if (!user) return
    const fetchChildren = async () => {
      setLoadingChildren(true)
      const { data: links } = await supabase
        .from('parent_student_links')
        .select('*')
        .eq('parent_id', user.id)
        .eq('status', 'accepted')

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

  // Fetch slots when tutor or month changes
  useEffect(() => {
    if (!selectedTutor) return
    const fetchSlots = async () => {
      setLoadingSlots(true)
      const monthStart = startOfMonth(currentMonth)
      const monthEnd = endOfMonth(currentMonth)

      const { data, error } = await supabase
        .from('availability_slots')
        .select('*')
        .eq('tutor_id', selectedTutor.user_id)
        .eq('is_booked', false)
        .gte('start_time', monthStart.toISOString())
        .lte('start_time', monthEnd.toISOString())
        .order('start_time', { ascending: true })

      if (error) {
        toast({ title: 'Error', description: 'Failed to load slots.', variant: 'destructive' })
      } else {
        setSlots(data ?? [])
      }
      setLoadingSlots(false)
    }
    fetchSlots()
  }, [selectedTutor, currentMonth])

  const slotsByDay = useMemo<SlotsByDay>(() => {
    const map: SlotsByDay = {}
    for (const slot of slots) {
      const key = format(new Date(slot.start_time), 'yyyy-MM-dd')
      if (!map[key]) map[key] = []
      map[key].push(slot)
    }
    return map
  }, [slots])

  const calendarDays = useMemo(() => {
    const start = startOfMonth(currentMonth)
    const end = endOfMonth(currentMonth)
    return eachDayOfInterval({ start, end })
  }, [currentMonth])

  const startDayOfWeek = getDay(startOfMonth(currentMonth)) // 0=Sun

  const selectedSlots = useMemo(
    () => slots.filter((s) => selectedSlotIds.has(s.id)),
    [slots, selectedSlotIds]
  )

  const totalCost = selectedTutor
    ? selectedSlots.reduce((acc, s) => {
        const hours =
          (new Date(s.end_time).getTime() - new Date(s.start_time).getTime()) / 3600000
        return acc + selectedTutor.hourly_rate * hours
      }, 0)
    : 0

  const toggleSlot = (slotId: string) => {
    setSelectedSlotIds((prev) => {
      const next = new Set(prev)
      if (next.has(slotId)) {
        next.delete(slotId)
      } else {
        next.add(slotId)
      }
      return next
    })
  }

  const handleSelectTutor = (tutor: TutorWithProfile) => {
    setSelectedTutor(tutor)
    setSelectedSlotIds(new Set())
    setCurrentMonth(startOfMonth(new Date()))
    setStep(2)
  }

  const handlePayAndBook = async () => {
    if (!user || !selectedTutor || !selectedChildId || selectedSlots.length === 0) return
    setSubmitting(true)

    try {
      const lessonSummary = `${selectedSlots.length} lesson${selectedSlots.length !== 1 ? 's' : ''} with ${selectedTutor.profile.full_name}`

      const { data, error } = await supabase.functions.invoke('create-checkout-session', {
        body: {
          tutorId: selectedTutor.user_id,
          tutorName: selectedTutor.profile.full_name,
          studentId: selectedChildId,
          parentId: user.id,
          slotIds: selectedSlots.map((s) => s.id),
          totalAmountGBP: totalCost,
          lessonSummary,
        },
      })

      if (error || !data?.url) {
        throw new Error(data?.error ?? error?.message ?? 'Failed to create payment session')
      }

      // Redirect to Stripe Checkout
      window.location.href = data.url
    } catch (err) {
      toast({
        title: 'Payment error',
        description: String(err),
        variant: 'destructive',
      })
      setSubmitting(false)
    }
  }

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <h1 className="text-3xl font-bold mb-6">Book a Lesson</h1>
      <StepIndicator currentStep={step} />

      {/* STEP 1: Select Tutor */}
      {step === 1 && (
        <div>
          <h2 className="text-xl font-semibold mb-4">Choose a Tutor</h2>
          {loadingTutors ? (
            <div className="text-muted-foreground">Loading tutors...</div>
          ) : tutors.length === 0 ? (
            <div className="text-muted-foreground">No verified tutors available at the moment.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {tutors.map((tutor) => {
                const wasBooked = previousTutorIds.has(tutor.user_id)
                return (
                <Card
                  key={tutor.user_id}
                  className={cn(
                    'cursor-pointer hover:border-primary hover:shadow-md transition-all',
                    wasBooked && 'border-green-200 bg-green-50/30'
                  )}
                  onClick={() => handleSelectTutor(tutor)}
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start gap-3">
                      {/* Avatar with photo or fallback */}
                      <div className="h-14 w-14 rounded-full bg-primary/10 overflow-hidden flex items-center justify-center shrink-0 border border-muted">
                        {tutor.profile.avatar_url ? (
                          <img
                            src={tutor.profile.avatar_url}
                            alt={tutor.profile.full_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-6 w-6 text-primary" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CardTitle className="text-base">{tutor.profile.full_name}</CardTitle>
                          {wasBooked && (
                            <Badge className="text-[10px] bg-green-100 text-green-700 border-green-200 hover:bg-green-100">
                              Booked before
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-sm text-muted-foreground mt-0.5">
                          <Star className="h-3.5 w-3.5 text-yellow-400 fill-yellow-400" />
                          {tutor.avgRating !== null ? (
                            <span>{tutor.avgRating} <span className="text-xs">({tutor.reviewCount})</span></span>
                          ) : (
                            <span>No reviews yet</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="flex flex-wrap gap-1 mb-2">
                      {tutor.subjects.slice(0, 4).map((s) => (
                        <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>
                      ))}
                      {tutor.subjects.length > 4 && (
                        <Badge variant="outline" className="text-xs">+{tutor.subjects.length - 4}</Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <p className="text-sm font-semibold text-primary">£{tutor.hourly_rate}/hr</p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs gap-1 shrink-0"
                        onClick={(e) => {
                          e.stopPropagation()
                          navigate('/parent/chat', { state: { dmTutorId: tutor.user_id } })
                        }}
                      >
                        <MessageSquare className="h-3 w-3" />
                        Message
                      </Button>
                    </div>
                    {tutor.bio && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-3">{tutor.bio}</p>
                    )}
                  </CardContent>
                </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Select Slots */}
      {step === 2 && selectedTutor && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold">
              Available Slots — <span className="text-primary">{selectedTutor.profile.full_name}</span>
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setStep(1)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Back
            </Button>
          </div>

          {/* Month Navigation */}
          <div className="flex items-center justify-between mb-4">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
              disabled={isBefore(subMonths(currentMonth, 1), startOfMonth(new Date()))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="font-semibold text-lg">{format(currentMonth, 'MMMM yyyy')}</span>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {loadingSlots ? (
            <div className="text-muted-foreground py-8 text-center">Loading slots...</div>
          ) : (
            <>
              {/* Calendar Grid */}
              <div className="border rounded-lg overflow-hidden">
                {/* Day Headers */}
                <div className="grid grid-cols-7 bg-muted text-center text-xs font-medium text-muted-foreground">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d} className="py-2">{d}</div>
                  ))}
                </div>
                {/* Day Cells */}
                <div className="grid grid-cols-7">
                  {Array.from({ length: startDayOfWeek }).map((_, i) => (
                    <div key={`empty-${i}`} className="border-t border-r p-1 min-h-[80px] bg-muted/30" />
                  ))}
                  {calendarDays.map((day) => {
                    const key = format(day, 'yyyy-MM-dd')
                    const daySlots = slotsByDay[key] ?? []
                    const isPast = isBefore(day, startOfDay(new Date()))
                    return (
                      <div
                        key={key}
                        className={cn(
                          'border-t border-r p-1 min-h-[80px] flex flex-col gap-1',
                          isPast && 'bg-muted/30'
                        )}
                      >
                        <span className={cn('text-xs font-medium', isPast && 'text-muted-foreground')}>
                          {format(day, 'd')}
                        </span>
                        {daySlots.map((slot) => {
                          const isSelected = selectedSlotIds.has(slot.id)
                          return (
                            <button
                              key={slot.id}
                              onClick={() => toggleSlot(slot.id)}
                              disabled={isPast}
                              className={cn(
                                'text-xs rounded px-1 py-0.5 text-left truncate transition-colors',
                                isSelected
                                  ? 'bg-primary text-primary-foreground'
                                  : 'bg-primary/10 text-primary hover:bg-primary/20',
                                isPast && 'opacity-50 cursor-not-allowed'
                              )}
                            >
                              {format(new Date(slot.start_time), 'h:mm a')}
                            </button>
                          )
                        })}
                        {daySlots.length === 0 && !isPast && (
                          <span className="text-[10px] text-muted-foreground">—</span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Selected Slots Summary */}
              <div className="mt-4 p-4 rounded-lg border bg-muted/40">
                <h3 className="font-semibold mb-2 text-sm">
                  Selected Slots ({selectedSlotIds.size})
                </h3>
                {selectedSlots.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Click on time slots above to select them.</p>
                ) : (
                  <ul className="space-y-1">
                    {selectedSlots.map((s) => (
                      <li key={s.id} className="text-sm flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                        {format(new Date(s.start_time), 'EEEE, MMMM d')} —{' '}
                        {format(new Date(s.start_time), 'h:mm a')} to {format(new Date(s.end_time), 'h:mm a')}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-4 flex justify-end">
                <Button
                  onClick={() => setStep(3)}
                  disabled={selectedSlotIds.size === 0}
                >
                  Continue to Confirm
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {/* STEP 3: Confirm Booking */}
      {step === 3 && selectedTutor && (
        <div className="max-w-xl">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold">Confirm Booking</h2>
            <Button variant="ghost" size="sm" onClick={() => setStep(2)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Back
            </Button>
          </div>

          <Card className="mb-4">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <User className="h-4 w-4 text-muted-foreground" />
                {selectedTutor.profile.full_name}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <p className="text-sm font-medium mb-1">Lessons ({selectedSlots.length})</p>
                <ul className="space-y-1">
                  {selectedSlots.map((s) => (
                    <li key={s.id} className="text-sm text-muted-foreground flex items-center gap-2">
                      <CircleDot className="h-3.5 w-3.5 text-primary" />
                      {format(new Date(s.start_time), 'EEE, MMM d')} •{' '}
                      {format(new Date(s.start_time), 'h:mm a')} – {format(new Date(s.end_time), 'h:mm a')}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex items-center justify-between pt-2 border-t">
                <span className="font-semibold">Total Cost</span>
                <span className="text-lg font-bold text-primary">£{totalCost.toFixed(2)}</span>
              </div>
            </CardContent>
          </Card>

          {/* Child Selector */}
          {loadingChildren ? (
            <div className="text-muted-foreground text-sm mb-4">Loading children...</div>
          ) : children.length === 0 ? (
            <div className="mb-4 p-3 rounded-md bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              No linked student accounts found.
            </div>
          ) : (
            <div className="mb-4">
              <label className="text-sm font-medium block mb-1">Booking for</label>
              <Select value={selectedChildId ?? ''} onValueChange={setSelectedChildId}>
                <SelectTrigger className="w-full">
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
          )}

          <Button
            className="w-full gap-2"
            onClick={handlePayAndBook}
            disabled={submitting || !selectedChildId || selectedSlots.length === 0}
          >
            <CreditCard className="h-4 w-4" />
            {submitting ? 'Redirecting to payment…' : `Pay £${totalCost.toFixed(2)} & Book`}
          </Button>
          <p className="text-center text-xs text-muted-foreground mt-2">
            Secure payment via Stripe. You will be redirected to complete your payment.
          </p>
        </div>
      )}
    </div>
  )
}
