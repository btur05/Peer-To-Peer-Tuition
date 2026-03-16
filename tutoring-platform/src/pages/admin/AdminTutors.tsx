import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '../../components/ui/dialog'
import { Avatar, AvatarFallback, AvatarImage } from '../../components/ui/avatar'
import { Separator } from '../../components/ui/separator'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import {
  CheckCircle,
  XCircle,
  Plus,
  Trash2,
  Search,
  ShieldCheck,
  AlertTriangle,
  Star,
  BookOpen,
} from 'lucide-react'

interface TutorRow {
  user_id: string
  bio: string | null
  subjects: string[]
  hourly_rate: number
  is_verified: boolean
  is_active: boolean
  pending_changes: Record<string, unknown> | null
  created_at: string
  profile: {
    full_name: string
    avatar_url: string | null
  } | null
  avg_rating: number | null
  lesson_count: number
}

export default function AdminTutors() {
  const { profile: adminProfile } = useAuthStore()
  const { toast } = useToast()

  const [tutors, setTutors] = useState<TutorRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  // Add tutor dialog
  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState({ email: '', password: '', fullName: '' })
  const [addLoading, setAddLoading] = useState(false)

  // Delete confirmation dialog
  const [deleteTarget, setDeleteTarget] = useState<TutorRow | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  useEffect(() => {
    fetchTutors()
  }, [])

  async function fetchTutors() {
    setLoading(true)
    const { data, error } = await supabase
      .from('tutor_profiles')
      .select('*, profile:profiles!tutor_profiles_user_id_fkey(full_name, avatar_url)')
      .order('created_at', { ascending: false })

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' })
      setLoading(false)
      return
    }

    // Fetch rating and lesson count per tutor
    const enriched: TutorRow[] = await Promise.all(
      (data ?? []).map(async (tutor) => {
        const [reviewRes, bookingRes] = await Promise.all([
          supabase
            .from('reviews')
            .select('rating')
            .eq('tutor_id', tutor.user_id),
          supabase
            .from('bookings')
            .select('id', { count: 'exact', head: true })
            .eq('tutor_id', tutor.user_id)
            .eq('status', 'completed'),
        ])
        const ratings = (reviewRes.data ?? []).map((r) => r.rating)
        const avg = ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null
        return {
          ...tutor,
          avg_rating: avg,
          lesson_count: bookingRes.count ?? 0,
        } as TutorRow
      })
    )

    setTutors(enriched)
    setLoading(false)
  }

  async function logAdminAction(action: string, targetId: string, metadata?: Record<string, unknown>) {
    if (!adminProfile) return
    await supabase.from('admin_logs').insert({
      actor_id: adminProfile.id,
      action,
      target_id: targetId,
      metadata: metadata ?? null,
    })
  }

  async function handleApprove(tutor: TutorRow) {
    const { error } = await supabase
      .from('tutor_profiles')
      .update({ is_verified: true })
      .eq('user_id', tutor.user_id)

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' })
      return
    }

    await logAdminAction('Approved tutor verification', tutor.user_id, {
      tutor_name: tutor.profile?.full_name ?? tutor.user_id,
    })
    toast({ title: 'Tutor approved', description: `${tutor.profile?.full_name} has been verified.` })
    setTutors((prev) => prev.map((t) => (t.user_id === tutor.user_id ? { ...t, is_verified: true } : t)))
  }

  async function handleReject(tutor: TutorRow) {
    const { error } = await supabase
      .from('tutor_profiles')
      .update({ is_active: false })
      .eq('user_id', tutor.user_id)

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' })
      return
    }

    await logAdminAction('Rejected tutor verification — deactivated account', tutor.user_id, {
      tutor_name: tutor.profile?.full_name ?? tutor.user_id,
    })
    toast({ title: 'Tutor rejected', description: `${tutor.profile?.full_name} has been deactivated.` })
    setTutors((prev) => prev.map((t) => (t.user_id === tutor.user_id ? { ...t, is_active: false } : t)))
  }

  async function handleToggleActive(tutor: TutorRow) {
    const newValue = !tutor.is_active
    const { error } = await supabase
      .from('tutor_profiles')
      .update({ is_active: newValue })
      .eq('user_id', tutor.user_id)

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' })
      return
    }

    await logAdminAction(
      newValue ? 'Activated tutor account' : 'Deactivated tutor account',
      tutor.user_id,
      { tutor_name: tutor.profile?.full_name ?? tutor.user_id }
    )
    toast({
      title: newValue ? 'Tutor activated' : 'Tutor deactivated',
      description: `${tutor.profile?.full_name} is now ${newValue ? 'active' : 'inactive'}.`,
    })
    setTutors((prev) => prev.map((t) => (t.user_id === tutor.user_id ? { ...t, is_active: newValue } : t)))
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleteLoading(true)

    // Delete cascade: tutor_profile, profile — auth user removal requires admin API
    const { error: tpErr } = await supabase
      .from('tutor_profiles')
      .delete()
      .eq('user_id', deleteTarget.user_id)

    if (tpErr) {
      toast({ title: 'Error deleting tutor profile', description: tpErr.message, variant: 'destructive' })
      setDeleteLoading(false)
      return
    }

    const { error: profErr } = await supabase
      .from('profiles')
      .delete()
      .eq('id', deleteTarget.user_id)

    if (profErr) {
      toast({ title: 'Error deleting profile', description: profErr.message, variant: 'destructive' })
      setDeleteLoading(false)
      return
    }

    await logAdminAction('Deleted tutor account', deleteTarget.user_id, {
      tutor_name: deleteTarget.profile?.full_name ?? deleteTarget.user_id,
    })
    toast({ title: 'Tutor deleted', description: `${deleteTarget.profile?.full_name} has been removed.` })
    setTutors((prev) => prev.filter((t) => t.user_id !== deleteTarget.user_id))
    setDeleteTarget(null)
    setDeleteLoading(false)
  }

  async function handleAddTutor() {
    if (!addForm.email || !addForm.password || !addForm.fullName) {
      toast({ title: 'All fields required', variant: 'destructive' })
      return
    }
    setAddLoading(true)

    // Sign up new tutor (creates auth user + profile via authStore pattern)
    const { data, error } = await supabase.auth.signUp({
      email: addForm.email,
      password: addForm.password,
      options: { data: { full_name: addForm.fullName, role: 'tutor' } },
    })

    if (error || !data.user) {
      toast({ title: 'Sign up failed', description: error?.message ?? 'Unknown error', variant: 'destructive' })
      setAddLoading(false)
      return
    }

    const userId = data.user.id

    // Insert profile
    const { error: profileErr } = await supabase.from('profiles').upsert({
      id: userId,
      role: 'tutor',
      full_name: addForm.fullName,
      avatar_url: null,
    })

    if (profileErr) {
      toast({ title: 'Error creating profile', description: profileErr.message, variant: 'destructive' })
      setAddLoading(false)
      return
    }

    // Insert tutor_profile
    const { error: tpErr } = await supabase.from('tutor_profiles').upsert({
      user_id: userId,
      bio: null,
      subjects: [],
      hourly_rate: 0,
      is_verified: false,
      is_active: true,
      pending_changes: null,
    })

    if (tpErr) {
      toast({ title: 'Error creating tutor profile', description: tpErr.message, variant: 'destructive' })
      setAddLoading(false)
      return
    }

    await logAdminAction('Created new tutor account', userId, { email: addForm.email, name: addForm.fullName })
    toast({ title: 'Tutor created', description: `${addForm.fullName} account has been created.` })
    setAddForm({ email: '', password: '', fullName: '' })
    setAddOpen(false)
    setAddLoading(false)
    fetchTutors()
  }

  const verificationQueue = tutors.filter((t) => !t.is_verified && t.is_active)

  const filtered = tutors.filter((t) => {
    const q = search.toLowerCase()
    return (
      !q ||
      t.profile?.full_name.toLowerCase().includes(q) ||
      t.subjects.some((s) => s.toLowerCase().includes(q))
    )
  })

  function initials(name: string | undefined) {
    if (!name) return '?'
    return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
  }

  return (
    <div className="space-y-8 p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tutor Management</h1>
          <p className="text-muted-foreground text-sm mt-1">Verify, manage and monitor all tutors</p>
        </div>
        <Button onClick={() => setAddOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Add Tutor
        </Button>
      </div>

      {/* Verification queue */}
      {verificationQueue.length > 0 && (
        <Card className="border-yellow-300 bg-yellow-50">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2 text-yellow-800">
              <AlertTriangle className="h-4 w-4" />
              Verification Queue ({verificationQueue.length})
            </CardTitle>
          </CardHeader>
          <Separator />
          <CardContent className="pt-4 space-y-3">
            {verificationQueue.map((tutor) => (
              <div
                key={tutor.user_id}
                className="flex items-center justify-between rounded-md border border-yellow-200 bg-white p-3 gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarImage src={tutor.profile?.avatar_url ?? undefined} />
                    <AvatarFallback>{initials(tutor.profile?.full_name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{tutor.profile?.full_name ?? 'Unknown'}</p>
                    <p className="text-xs text-muted-foreground">
                      {tutor.subjects.length > 0 ? tutor.subjects.join(', ') : 'No subjects set'} &bull; £{tutor.hourly_rate}/hr
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button size="sm" variant="outline" className="gap-1.5 border-green-400 text-green-700 hover:bg-green-50" onClick={() => handleApprove(tutor)}>
                    <CheckCircle className="h-3.5 w-3.5" />
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5 border-red-400 text-red-700 hover:bg-red-50" onClick={() => handleReject(tutor)}>
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name or subject…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Tutors table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-muted-foreground text-sm py-16">No tutors found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40">
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Tutor</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Subjects</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Rate</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Rating</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Lessons</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Verified</th>
                    <th className="text-right px-4 py-3 font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((tutor) => (
                    <tr key={tutor.user_id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarImage src={tutor.profile?.avatar_url ?? undefined} />
                            <AvatarFallback className="text-xs">{initials(tutor.profile?.full_name)}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium truncate max-w-[160px]">
                            {tutor.profile?.full_name ?? 'Unknown'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {tutor.subjects.length > 0 ? (
                            tutor.subjects.slice(0, 3).map((s) => (
                              <Badge key={s} variant="secondary" className="text-xs py-0">
                                {s}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-muted-foreground text-xs">None</span>
                          )}
                          {tutor.subjects.length > 3 && (
                            <Badge variant="outline" className="text-xs py-0">
                              +{tutor.subjects.length - 3}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium">£{tutor.hourly_rate}/hr</td>
                      <td className="px-4 py-3">
                        {tutor.avg_rating != null ? (
                          <span className="flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                            {tutor.avg_rating.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">No reviews</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1.5">
                          <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
                          {tutor.lesson_count}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={tutor.is_active ? 'success' : 'destructive'}
                          className="text-xs"
                        >
                          {tutor.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {tutor.is_verified ? (
                          <Badge variant="success" className="gap-1 text-xs">
                            <ShieldCheck className="h-3 w-3" />
                            Verified
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="text-xs">Pending</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className={cn(
                              'text-xs h-7',
                              tutor.is_active
                                ? 'border-red-300 text-red-600 hover:bg-red-50'
                                : 'border-green-300 text-green-600 hover:bg-green-50'
                            )}
                            onClick={() => handleToggleActive(tutor)}
                          >
                            {tutor.is_active ? 'Deactivate' : 'Activate'}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleteTarget(tutor)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Tutor Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Tutor</DialogTitle>
            <DialogDescription>
              Create a tutor account. The user will receive an email confirmation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="add-name">Full Name</Label>
              <Input
                id="add-name"
                placeholder="Jane Smith"
                value={addForm.fullName}
                onChange={(e) => setAddForm((f) => ({ ...f, fullName: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-email">Email</Label>
              <Input
                id="add-email"
                type="email"
                placeholder="jane@example.com"
                value={addForm.email}
                onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-password">Temporary Password</Label>
              <Input
                id="add-password"
                type="password"
                placeholder="Min 6 characters"
                value={addForm.password}
                onChange={(e) => setAddForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)} disabled={addLoading}>
              Cancel
            </Button>
            <Button onClick={handleAddTutor} disabled={addLoading}>
              {addLoading ? 'Creating…' : 'Create Tutor'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Tutor</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{' '}
              <span className="font-semibold">{deleteTarget?.profile?.full_name}</span>? This action
              cannot be undone and will remove all their profile data.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleteLoading}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleteLoading}>
              {deleteLoading ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
