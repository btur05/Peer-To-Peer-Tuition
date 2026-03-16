import { useEffect, useState, useCallback } from 'react'
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  addMonths,
  subMonths,
  getDay,
  parseISO,
  isAfter,
  isBefore,
} from 'date-fns'
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  Clock,
  AlertCircle,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Button } from '../../components/ui/button'
import { Badge } from '../../components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import type { AvailabilitySlot } from '../../types/database'

// ---------------------------------------------------------------------------
// Zod schema
// ---------------------------------------------------------------------------

const slotSchema = z
  .object({
    date: z.string().min(1, 'Date is required'),
    startTime: z.string().min(1, 'Start time is required'),
    endTime: z.string().min(1, 'End time is required'),
  })
  .refine(
    (d) => {
      const start = new Date(`${d.date}T${d.startTime}`)
      const end = new Date(`${d.date}T${d.endTime}`)
      return isAfter(end, start)
    },
    { message: 'End time must be after start time', path: ['endTime'] }
  )

type SlotFormValues = z.infer<typeof slotSchema>

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTimeRange(start: string, end: string) {
  return `${format(parseISO(start), 'HH:mm')} – ${format(parseISO(end), 'HH:mm')}`
}

function slotsOverlap(
  newStart: Date,
  newEnd: Date,
  existing: AvailabilitySlot[],
  excludeId?: string
): boolean {
  return existing
    .filter((s) => s.id !== excludeId)
    .some((s) => {
      const sStart = parseISO(s.start_time)
      const sEnd = parseISO(s.end_time)
      return isBefore(newStart, sEnd) && isAfter(newEnd, sStart)
    })
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TutorAvailability() {
  const { profile } = useAuthStore()
  const { toast } = useToast()

  const [isApproved, setIsApproved] = useState<boolean | null>(null)
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDay, setSelectedDay] = useState<Date | null>(null)

  // Dialogs
  const [slotDialogOpen, setSlotDialogOpen] = useState(false)
  const [editingSlot, setEditingSlot] = useState<AvailabilitySlot | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deletingSlot, setDeletingSlot] = useState<AvailabilitySlot | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<SlotFormValues>({ resolver: zodResolver(slotSchema) })

  // Check approval status
  useEffect(() => {
    if (!profile?.id) return
    supabase
      .from('tutor_profiles')
      .select('application_status')
      .eq('user_id', profile.id)
      .single()
      .then(({ data }) => {
        setIsApproved(data?.application_status === 'approved')
      })
  }, [profile?.id])

  // ---------------------------------------------------------------------------
  // Data fetching
  // ---------------------------------------------------------------------------

  const fetchSlots = useCallback(async () => {
    if (!profile?.id) return
    setLoading(true)
    const monthStart = startOfMonth(currentMonth)
    const monthEnd = endOfMonth(currentMonth)

    const { data, error } = await supabase
      .from('availability_slots')
      .select('*')
      .eq('tutor_id', profile.id)
      .gte('start_time', monthStart.toISOString())
      .lte('start_time', monthEnd.toISOString())
      .order('start_time', { ascending: true })

    if (error) {
      toast({ title: 'Error', description: 'Failed to load slots.', variant: 'destructive' })
    } else {
      setSlots(data ?? [])
    }
    setLoading(false)
  }, [profile?.id, currentMonth])

  useEffect(() => {
    fetchSlots()
  }, [fetchSlots])

  // ---------------------------------------------------------------------------
  // Calendar helpers
  // ---------------------------------------------------------------------------

  const daysInMonth = eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end: endOfMonth(currentMonth),
  })

  // Leading empty cells (Monday-based week)
  const leadingBlanks = (getDay(startOfMonth(currentMonth)) + 6) % 7

  function slotsForDay(day: Date) {
    return slots.filter((s) => isSameDay(parseISO(s.start_time), day))
  }

  // ---------------------------------------------------------------------------
  // Dialog control
  // ---------------------------------------------------------------------------

  function openAddDialog(day?: Date) {
    setEditingSlot(null)
    reset({
      date: day ? format(day, 'yyyy-MM-dd') : '',
      startTime: '',
      endTime: '',
    })
    setSlotDialogOpen(true)
  }

  function openEditDialog(slot: AvailabilitySlot) {
    if (slot.is_booked) return
    setEditingSlot(slot)
    setValue('date', format(parseISO(slot.start_time), 'yyyy-MM-dd'))
    setValue('startTime', format(parseISO(slot.start_time), 'HH:mm'))
    setValue('endTime', format(parseISO(slot.end_time), 'HH:mm'))
    setSlotDialogOpen(true)
  }

  function openDeleteDialog(slot: AvailabilitySlot) {
    if (slot.is_booked) return
    setDeletingSlot(slot)
    setDeleteDialogOpen(true)
  }

  // ---------------------------------------------------------------------------
  // Save slot
  // ---------------------------------------------------------------------------

  async function onSubmit(values: SlotFormValues) {
    if (!profile?.id) return
    setSaving(true)
    try {
      const newStart = new Date(`${values.date}T${values.startTime}`)
      const newEnd = new Date(`${values.date}T${values.endTime}`)

      // Fetch all tutor slots for overlap check (not just current month)
      const { data: allSlots } = await supabase
        .from('availability_slots')
        .select('*')
        .eq('tutor_id', profile.id)

      if (slotsOverlap(newStart, newEnd, allSlots ?? [], editingSlot?.id)) {
        toast({
          title: 'Overlap detected',
          description: 'This slot overlaps with an existing one.',
          variant: 'destructive',
        })
        return
      }

      if (editingSlot) {
        const { error } = await supabase
          .from('availability_slots')
          .update({
            start_time: newStart.toISOString(),
            end_time: newEnd.toISOString(),
          })
          .eq('id', editingSlot.id)
        if (error) throw error
        toast({ title: 'Slot updated' })
      } else {
        const { error } = await supabase.from('availability_slots').insert({
          tutor_id: profile.id,
          start_time: newStart.toISOString(),
          end_time: newEnd.toISOString(),
          is_booked: false,
        })
        if (error) throw error
        toast({ title: 'Slot added' })
      }

      setSlotDialogOpen(false)
      await fetchSlots()
    } catch {
      toast({ title: 'Error', description: 'Failed to save slot.', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  // ---------------------------------------------------------------------------
  // Delete slot
  // ---------------------------------------------------------------------------

  async function handleDelete() {
    if (!deletingSlot) return
    setDeleting(true)
    try {
      const { error } = await supabase
        .from('availability_slots')
        .delete()
        .eq('id', deletingSlot.id)
      if (error) throw error
      toast({ title: 'Slot deleted' })
      setDeleteDialogOpen(false)
      setDeletingSlot(null)
      await fetchSlots()
    } catch {
      toast({ title: 'Error', description: 'Failed to delete slot.', variant: 'destructive' })
    } finally {
      setDeleting(false)
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (isApproved === false) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="max-w-md text-center space-y-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 mx-auto">
            <Clock className="h-7 w-7 text-amber-600" />
          </div>
          <div>
            <h2 className="text-xl font-semibold">Availability Not Available Yet</h2>
            <p className="text-muted-foreground text-sm mt-1">
              You can set your availability once your tutor account has been approved by the admin
              team. Check your dashboard for application status updates.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Availability</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Manage your teaching slots. Students can only book slots you've added here.
          </p>
        </div>
        <Button onClick={() => openAddDialog()} className="gap-2">
          <Plus className="h-4 w-4" />
          Add Slot
        </Button>
      </div>

      {/* Calendar card */}
      <Card>
        <CardHeader className="pb-2">
          {/* Month navigation */}
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <CardTitle className="text-base">
              {format(currentMonth, 'MMMM yyyy')}
            </CardTitle>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {/* Day-of-week headers */}
          <div className="grid grid-cols-7 text-center mb-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="text-xs font-medium text-muted-foreground py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-1">
            {/* Leading blanks */}
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} />
            ))}

            {/* Days */}
            {daysInMonth.map((day) => {
              const daySlots = slotsForDay(day)
              const isSelected = selectedDay && isSameDay(day, selectedDay)
              const isToday = isSameDay(day, new Date())

              return (
                <button
                  key={day.toISOString()}
                  className={cn(
                    'min-h-[72px] rounded-md border p-1.5 text-left text-xs transition-colors hover:bg-muted/50 focus:outline-none focus:ring-2 focus:ring-ring',
                    isSelected && 'ring-2 ring-primary bg-primary/5',
                    isToday && 'border-primary/50'
                  )}
                  onClick={() => setSelectedDay(isSameDay(day, selectedDay ?? new Date('')) ? null : day)}
                >
                  <span
                    className={cn(
                      'inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-medium',
                      isToday && 'bg-primary text-primary-foreground'
                    )}
                  >
                    {format(day, 'd')}
                  </span>

                  <div className="mt-1 space-y-0.5">
                    {daySlots.slice(0, 2).map((s) => (
                      <div
                        key={s.id}
                        className={cn(
                          'truncate rounded px-1 py-0.5 text-[10px] font-medium leading-tight',
                          s.is_booked
                            ? 'bg-orange-100 text-orange-700'
                            : 'bg-primary/10 text-primary'
                        )}
                      >
                        {format(parseISO(s.start_time), 'HH:mm')}
                      </div>
                    ))}
                    {daySlots.length > 2 && (
                      <div className="text-[10px] text-muted-foreground px-1">
                        +{daySlots.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Legend */}
          <div className="flex items-center gap-4 mt-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <div className="h-3 w-3 rounded bg-primary/10 border border-primary/30" />
              Available
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-3 w-3 rounded bg-orange-100 border border-orange-300" />
              Booked
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Selected day detail panel */}
      {selectedDay && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between text-base">
              <span>{format(selectedDay, 'EEEE, d MMMM yyyy')}</span>
              <Button size="sm" className="gap-1.5" onClick={() => openAddDialog(selectedDay)}>
                <Plus className="h-3.5 w-3.5" />
                Add Slot
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : slotsForDay(selectedDay).length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
                <AlertCircle className="h-6 w-6" />
                <p className="text-sm">No slots on this day.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {slotsForDay(selectedDay).map((slot) => (
                  <li
                    key={slot.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium">
                        {formatTimeRange(slot.start_time, slot.end_time)}
                      </span>
                      <Badge variant={slot.is_booked ? 'warning' : 'success'}>
                        {slot.is_booked ? 'Booked' : 'Available'}
                      </Badge>
                    </div>

                    {!slot.is_booked && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEditDialog(slot)}
                          title="Edit slot"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() => openDeleteDialog(slot)}
                          title="Delete slot"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* All slots list (compact, below calendar) */}
      {!selectedDay && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">All Slots This Month</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : slots.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
                <AlertCircle className="h-8 w-8" />
                <p className="text-sm">No availability slots this month. Add one to get started!</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {slots.map((slot) => (
                  <li
                    key={slot.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2"
                  >
                    <div className="flex items-center gap-3">
                      <Clock className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div>
                        <p className="text-sm font-medium">
                          {format(parseISO(slot.start_time), 'EEE, d MMM')}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatTimeRange(slot.start_time, slot.end_time)}
                        </p>
                      </div>
                      <Badge variant={slot.is_booked ? 'warning' : 'success'}>
                        {slot.is_booked ? 'Booked' : 'Available'}
                      </Badge>
                    </div>

                    {!slot.is_booked && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEditDialog(slot)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() => openDeleteDialog(slot)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Add / Edit Slot Dialog */}
      <Dialog open={slotDialogOpen} onOpenChange={setSlotDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingSlot ? 'Edit Slot' : 'Add Availability Slot'}</DialogTitle>
            <DialogDescription>
              {editingSlot
                ? 'Update the time for this slot.'
                : 'Choose a date and time range for your new availability slot.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                type="date"
                {...register('date')}
                className={cn(errors.date && 'border-destructive')}
              />
              {errors.date && (
                <p className="text-xs text-destructive">{errors.date.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="startTime">Start Time</Label>
                <Input
                  id="startTime"
                  type="time"
                  {...register('startTime')}
                  className={cn(errors.startTime && 'border-destructive')}
                />
                {errors.startTime && (
                  <p className="text-xs text-destructive">{errors.startTime.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endTime">End Time</Label>
                <Input
                  id="endTime"
                  type="time"
                  {...register('endTime')}
                  className={cn(errors.endTime && 'border-destructive')}
                />
                {errors.endTime && (
                  <p className="text-xs text-destructive">{errors.endTime.message}</p>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSlotDialogOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : editingSlot ? 'Update Slot' : 'Add Slot'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Slot</DialogTitle>
            <DialogDescription>
              {deletingSlot && (
                <>
                  Are you sure you want to delete the slot on{' '}
                  <strong>
                    {format(parseISO(deletingSlot.start_time), 'EEE, d MMM yyyy')}
                  </strong>{' '}
                  from{' '}
                  <strong>
                    {formatTimeRange(deletingSlot.start_time, deletingSlot.end_time)}
                  </strong>
                  ? This action cannot be undone.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
