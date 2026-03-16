import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Label } from '../../components/ui/label'
import { Textarea } from '../../components/ui/textarea'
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
  Clock,
  ArrowRight,
  ImageIcon,
  Phone,
  Mail,
  ClipboardList,
  UserCheck,
} from 'lucide-react'
import type { TutorProfileChanges } from '../../types/database'

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

interface PendingApproval {
  user_id: string
  bio: string | null
  subjects: string[]
  hourly_rate: number
  avatar_url: string | null
  pending_changes: Partial<TutorProfileChanges>
  profile: {
    full_name: string
    avatar_url: string | null
  } | null
}

interface TutorApplication {
  user_id: string
  interview_answers: Record<string, string>
  profile: {
    full_name: string
    avatar_url: string | null
    email: string | null
  } | null
}

// ─────────────────────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────────────────────

function initials(name: string | undefined) {
  if (!name) return '?'
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

// ─────────────────────────────────────────────────────────────
// Profile-changes tab helpers
// ─────────────────────────────────────────────────────────────

interface CompareFieldProps {
  label: string
  current: React.ReactNode
  proposed: React.ReactNode
  changed: boolean
}

function CompareField({ label, current, proposed, changed }: CompareFieldProps) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        <div
          className={cn(
            'rounded-md border p-2.5 text-sm bg-muted/30',
            changed && 'border-red-200 bg-red-50/40'
          )}
        >
          <p className="text-xs text-muted-foreground mb-1">Current</p>
          <div className="font-medium text-foreground/80">
            {current ?? <span className="text-muted-foreground italic">Not set</span>}
          </div>
        </div>
        <div
          className={cn(
            'rounded-md border p-2.5 text-sm bg-muted/30',
            changed && 'border-green-200 bg-green-50/60'
          )}
        >
          <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
            Proposed{' '}
            {changed && <span className="inline-block h-1.5 w-1.5 rounded-full bg-green-500" />}
          </p>
          <div className={cn('font-medium', changed ? 'text-green-800' : 'text-foreground/80')}>
            {proposed ?? <span className="text-muted-foreground italic">Not set</span>}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────
// Application question labels
// ─────────────────────────────────────────────────────────────

const QUESTION_LABELS: Record<string, string> = {
  subjects: 'Subjects & Levels',
  qualifications: 'Qualifications',
  experience: 'Tutoring Experience',
  teaching_style: 'Teaching Style',
  struggling_students: 'Supporting Struggling Students',
  availability: 'Availability',
  phone: 'Phone Number',
}

const QUESTION_ORDER = [
  'subjects',
  'qualifications',
  'experience',
  'teaching_style',
  'struggling_students',
  'availability',
  'phone',
]

// ─────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────

export default function AdminApprovals() {
  const { profile: adminProfile } = useAuthStore()
  const { toast } = useToast()

  const [tab, setTab] = useState<'applications' | 'changes'>('applications')

  // Applications state
  const [applications, setApplications] = useState<TutorApplication[]>([])
  const [applicationsLoading, setApplicationsLoading] = useState(true)
  const [rejectAppTarget, setRejectAppTarget] = useState<TutorApplication | null>(null)
  const [rejectAppReason, setRejectAppReason] = useState('')

  // Profile changes state
  const [approvals, setApprovals] = useState<PendingApproval[]>([])
  const [changesLoading, setChangesLoading] = useState(true)
  const [rejectTarget, setRejectTarget] = useState<PendingApproval | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    fetchApplications()
    fetchApprovals()
  }, [])

  // ── Applications ─────────────────────────────────────────

  async function fetchApplications() {
    setApplicationsLoading(true)
    const { data, error } = await supabase
      .from('tutor_profiles')
      .select(
        '*, profile:profiles!tutor_profiles_user_id_fkey(full_name, avatar_url, email)'
      )
      .eq('application_status', 'pending_interview')
      .not('interview_answers', 'is', null)
      .order('created_at', { ascending: true })

    if (error) {
      toast({ title: 'Error loading applications', description: error.message, variant: 'destructive' })
    } else {
      setApplications((data ?? []) as TutorApplication[])
    }
    setApplicationsLoading(false)
  }

  async function handleApproveApplication(app: TutorApplication) {
    setActionLoading(true)
    const { error } = await supabase
      .from('tutor_profiles')
      .update({ application_status: 'approved', is_verified: true })
      .eq('user_id', app.user_id)

    if (error) {
      toast({ title: 'Error approving application', description: error.message, variant: 'destructive' })
      setActionLoading(false)
      return
    }

    await logAdminAction('Approved tutor application', app.user_id, {
      tutor_name: app.profile?.full_name,
    })

    toast({
      title: 'Application approved',
      description: `${app.profile?.full_name ?? 'Tutor'}'s account has been approved.`,
    })

    setApplications((prev) => prev.filter((a) => a.user_id !== app.user_id))
    setActionLoading(false)
  }

  async function handleRejectApplication() {
    if (!rejectAppTarget) return
    setActionLoading(true)

    const { error } = await supabase
      .from('tutor_profiles')
      .update({ application_status: 'rejected' })
      .eq('user_id', rejectAppTarget.user_id)

    if (error) {
      toast({ title: 'Error rejecting application', description: error.message, variant: 'destructive' })
      setActionLoading(false)
      return
    }

    await logAdminAction('Rejected tutor application', rejectAppTarget.user_id, {
      tutor_name: rejectAppTarget.profile?.full_name,
      reason: rejectAppReason || 'No reason provided',
    })

    toast({
      title: 'Application rejected',
      description: `${rejectAppTarget.profile?.full_name ?? 'Tutor'}'s application has been rejected.`,
    })

    setApplications((prev) => prev.filter((a) => a.user_id !== rejectAppTarget.user_id))
    setRejectAppTarget(null)
    setRejectAppReason('')
    setActionLoading(false)
  }

  // ── Profile changes ──────────────────────────────────────

  async function fetchApprovals() {
    setChangesLoading(true)
    const { data, error } = await supabase
      .from('tutor_profiles')
      .select('*, profile:profiles!tutor_profiles_user_id_fkey(full_name, avatar_url)')
      .not('pending_changes', 'is', null)
      .order('created_at', { ascending: true })

    if (error) {
      toast({ title: 'Error loading approvals', description: error.message, variant: 'destructive' })
    } else {
      setApprovals((data ?? []) as PendingApproval[])
    }
    setChangesLoading(false)
  }

  async function logAdminAction(
    action: string,
    targetId: string,
    metadata?: Record<string, unknown>
  ) {
    if (!adminProfile) return
    await supabase.from('admin_logs').insert({
      actor_id: adminProfile.id,
      action,
      target_id: targetId,
      metadata: metadata ?? null,
    })
  }

  async function handleApprove(approval: PendingApproval) {
    setActionLoading(true)
    const changes = approval.pending_changes
    const updatePayload: Record<string, unknown> = { pending_changes: null }
    if ('bio' in changes) updatePayload.bio = changes.bio
    if ('subjects' in changes) updatePayload.subjects = changes.subjects
    if ('hourly_rate' in changes) updatePayload.hourly_rate = changes.hourly_rate
    if ('avatar_url' in changes) {
      updatePayload.avatar_url = changes.avatar_url
      await supabase
        .from('profiles')
        .update({ avatar_url: changes.avatar_url })
        .eq('id', approval.user_id)
    }

    const { error } = await supabase
      .from('tutor_profiles')
      .update(updatePayload)
      .eq('user_id', approval.user_id)

    if (error) {
      toast({ title: 'Error approving changes', description: error.message, variant: 'destructive' })
      setActionLoading(false)
      return
    }

    await logAdminAction('Approved tutor profile changes', approval.user_id, {
      tutor_name: approval.profile?.full_name,
      approved_fields: Object.keys(changes).join(', '),
    })

    toast({
      title: 'Changes approved',
      description: `${approval.profile?.full_name}'s profile has been updated.`,
    })

    setApprovals((prev) => prev.filter((a) => a.user_id !== approval.user_id))
    setActionLoading(false)
  }

  async function handleReject() {
    if (!rejectTarget) return
    setActionLoading(true)

    const { error } = await supabase
      .from('tutor_profiles')
      .update({ pending_changes: null })
      .eq('user_id', rejectTarget.user_id)

    if (error) {
      toast({ title: 'Error rejecting changes', description: error.message, variant: 'destructive' })
      setActionLoading(false)
      return
    }

    await logAdminAction('Rejected tutor profile changes', rejectTarget.user_id, {
      tutor_name: rejectTarget.profile?.full_name,
      reason: rejectReason || 'No reason provided',
      rejected_fields: Object.keys(rejectTarget.pending_changes).join(', '),
    })

    toast({
      title: 'Changes rejected',
      description: `${rejectTarget.profile?.full_name}'s proposed changes have been discarded.`,
    })

    setApprovals((prev) => prev.filter((a) => a.user_id !== rejectTarget.user_id))
    setRejectTarget(null)
    setRejectReason('')
    setActionLoading(false)
  }

  function renderSubjects(subjects: string[] | undefined) {
    if (!subjects || subjects.length === 0)
      return <span className="text-muted-foreground italic">None</span>
    return (
      <div className="flex flex-wrap gap-1">
        {subjects.map((s) => (
          <Badge key={s} variant="secondary" className="text-xs py-0">
            {s}
          </Badge>
        ))}
      </div>
    )
  }

  function isChanged<K extends keyof TutorProfileChanges>(approval: PendingApproval, field: K): boolean {
    return field in approval.pending_changes
  }

  // ── Render ────────────────────────────────────────────────

  return (
    <div className="space-y-8 p-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Approvals</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Review tutor applications and profile change requests
        </p>
      </div>

      {/* Tab switcher */}
      <div className="flex gap-1 rounded-lg border bg-muted/30 p-1 w-fit">
        <button
          onClick={() => setTab('applications')}
          className={cn(
            'flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors',
            tab === 'applications'
              ? 'bg-background shadow-sm text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <ClipboardList className="h-4 w-4" />
          Tutor Applications
          {applications.length > 0 && (
            <Badge variant="destructive" className="ml-1 text-[10px] h-4 px-1.5">
              {applications.length}
            </Badge>
          )}
        </button>
        <button
          onClick={() => setTab('changes')}
          className={cn(
            'flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors',
            tab === 'changes'
              ? 'bg-background shadow-sm text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <UserCheck className="h-4 w-4" />
          Profile Changes
          {approvals.length > 0 && (
            <Badge variant="warning" className="ml-1 text-[10px] h-4 px-1.5">
              {approvals.length}
            </Badge>
          )}
        </button>
      </div>

      {/* ── Applications tab ── */}
      {tab === 'applications' && (
        <>
          {applicationsLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : applications.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-20 text-center gap-3">
                <CheckCircle className="h-10 w-10 text-green-400" />
                <div>
                  <p className="font-semibold text-lg">No pending applications</p>
                  <p className="text-muted-foreground text-sm mt-1">
                    All tutor applications have been processed.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-yellow-500" />
                <span className="text-sm font-medium">
                  {applications.length} pending{' '}
                  {applications.length === 1 ? 'application' : 'applications'}
                </span>
              </div>

              {applications.map((app) => {
                const answers = app.interview_answers ?? {}
                const phone = answers.phone
                const email = app.profile?.email

                return (
                  <Card key={app.user_id} className="overflow-hidden">
                    <CardHeader className="pb-3 bg-muted/20">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10 shrink-0">
                            <AvatarImage src={app.profile?.avatar_url ?? undefined} />
                            <AvatarFallback>{initials(app.profile?.full_name)}</AvatarFallback>
                          </Avatar>
                          <div>
                            <CardTitle className="text-base">
                              {app.profile?.full_name ?? 'Unknown Tutor'}
                            </CardTitle>
                            <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
                              {email && (
                                <span className="flex items-center gap-1">
                                  <Mail className="h-3 w-3" />
                                  {email}
                                </span>
                              )}
                              {phone && (
                                <span className="flex items-center gap-1 font-medium text-foreground">
                                  <Phone className="h-3 w-3" />
                                  {phone}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5 border-red-300 text-red-600 hover:bg-red-50"
                            onClick={() => setRejectAppTarget(app)}
                            disabled={actionLoading}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            className="gap-1.5 bg-green-600 hover:bg-green-700"
                            onClick={() => handleApproveApplication(app)}
                            disabled={actionLoading}
                          >
                            <CheckCircle className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <Separator />
                    <CardContent className="pt-5 space-y-5">
                      {QUESTION_ORDER.filter((k) => k !== 'phone').map((key) => {
                        const answer = answers[key]
                        if (!answer) return null
                        return (
                          <div key={key} className="space-y-1.5">
                            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                              {QUESTION_LABELS[key] ?? key}
                            </p>
                            <p className="text-sm rounded-md border bg-muted/20 px-3 py-2 whitespace-pre-wrap">
                              {answer}
                            </p>
                          </div>
                        )
                      })}
                      <p className="text-xs text-muted-foreground flex items-center gap-1.5 pt-1">
                        <Phone className="h-3 w-3" />
                        Contact applicant on <strong>{phone ?? 'number not provided'}</strong> to
                        conduct a verbal interview, then approve or reject above.
                      </p>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}

          {/* Reject application dialog */}
          <Dialog
            open={!!rejectAppTarget}
            onOpenChange={(open) => {
              if (!open) {
                setRejectAppTarget(null)
                setRejectAppReason('')
              }
            }}
          >
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle>Reject Application</DialogTitle>
                <DialogDescription>
                  Rejecting will mark{' '}
                  <span className="font-semibold">{rejectAppTarget?.profile?.full_name}</span>'s
                  application as rejected. They will see this status on their dashboard.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="reject-app-reason">Reason (optional, for your records)</Label>
                <Textarea
                  id="reject-app-reason"
                  placeholder="e.g. Did not meet qualification requirements"
                  value={rejectAppReason}
                  onChange={(e) => setRejectAppReason(e.target.value)}
                  rows={3}
                />
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setRejectAppTarget(null)
                    setRejectAppReason('')
                  }}
                  disabled={actionLoading}
                >
                  Cancel
                </Button>
                <Button variant="destructive" onClick={handleRejectApplication} disabled={actionLoading}>
                  {actionLoading ? 'Rejecting…' : 'Confirm Reject'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}

      {/* ── Profile changes tab ── */}
      {tab === 'changes' && (
        <>
          {changesLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : approvals.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-20 text-center gap-3">
                <CheckCircle className="h-10 w-10 text-green-400" />
                <div>
                  <p className="font-semibold text-lg">All caught up!</p>
                  <p className="text-muted-foreground text-sm mt-1">
                    There are no pending profile change requests.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-yellow-500" />
                <span className="text-sm font-medium">
                  {approvals.length} pending {approvals.length === 1 ? 'request' : 'requests'}
                </span>
              </div>

              {approvals.map((approval) => {
                const pc = approval.pending_changes
                return (
                  <Card key={approval.user_id} className="overflow-hidden">
                    <CardHeader className="pb-3 bg-muted/20">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10 shrink-0">
                            <AvatarImage src={approval.profile?.avatar_url ?? undefined} />
                            <AvatarFallback>{initials(approval.profile?.full_name)}</AvatarFallback>
                          </Avatar>
                          <div>
                            <CardTitle className="text-base">
                              {approval.profile?.full_name ?? 'Unknown Tutor'}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Requesting changes to:{' '}
                              <span className="font-medium text-foreground">
                                {Object.keys(pc).join(', ')}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5 border-red-300 text-red-600 hover:bg-red-50"
                            onClick={() => setRejectTarget(approval)}
                            disabled={actionLoading}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            className="gap-1.5 bg-green-600 hover:bg-green-700"
                            onClick={() => handleApprove(approval)}
                            disabled={actionLoading}
                          >
                            <CheckCircle className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    <Separator />
                    <CardContent className="pt-5 space-y-5">
                      {('bio' in pc) && (
                        <CompareField
                          label="Bio"
                          current={<p className="whitespace-pre-wrap text-sm">{approval.bio}</p>}
                          proposed={<p className="whitespace-pre-wrap text-sm">{pc.bio}</p>}
                          changed={isChanged(approval, 'bio')}
                        />
                      )}

                      {('subjects' in pc) && (
                        <CompareField
                          label="Subjects"
                          current={renderSubjects(approval.subjects)}
                          proposed={renderSubjects(pc.subjects)}
                          changed={isChanged(approval, 'subjects')}
                        />
                      )}

                      {('hourly_rate' in pc) && (
                        <CompareField
                          label="Hourly Rate"
                          current={<span>£{approval.hourly_rate}/hr</span>}
                          proposed={<span>£{pc.hourly_rate}/hr</span>}
                          changed={isChanged(approval, 'hourly_rate')}
                        />
                      )}

                      {('avatar_url' in pc) && (
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                            Profile Photo
                          </p>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <p className="text-xs text-muted-foreground">Current</p>
                              {approval.avatar_url ? (
                                <img
                                  src={approval.avatar_url}
                                  alt="Current avatar"
                                  className="h-20 w-20 rounded-full object-cover border"
                                />
                              ) : (
                                <div className="h-20 w-20 rounded-full bg-muted flex items-center justify-center border">
                                  <ImageIcon className="h-6 w-6 text-muted-foreground" />
                                </div>
                              )}
                            </div>
                            <div className="space-y-2">
                              <p className="text-xs text-muted-foreground flex items-center gap-1">
                                Proposed{' '}
                                <span className="inline-block h-1.5 w-1.5 rounded-full bg-green-500" />
                              </p>
                              {pc.avatar_url ? (
                                <img
                                  src={pc.avatar_url}
                                  alt="Proposed avatar"
                                  className="h-20 w-20 rounded-full object-cover border-2 border-green-400"
                                />
                              ) : (
                                <div className="h-20 w-20 rounded-full bg-muted flex items-center justify-center border">
                                  <ImageIcon className="h-6 w-6 text-muted-foreground" />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-2 text-xs text-muted-foreground">
                        <span>
                          Approving will apply {Object.keys(pc).length} change
                          {Object.keys(pc).length !== 1 ? 's' : ''} to the live profile
                        </span>
                        <ArrowRight className="h-3 w-3" />
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}

          {/* Reject profile changes dialog */}
          <Dialog
            open={!!rejectTarget}
            onOpenChange={(open) => {
              if (!open) {
                setRejectTarget(null)
                setRejectReason('')
              }
            }}
          >
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle>Reject Profile Changes</DialogTitle>
                <DialogDescription>
                  Rejecting will discard all proposed changes for{' '}
                  <span className="font-semibold">{rejectTarget?.profile?.full_name}</span>.
                  Optionally provide a reason for your records.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="reject-reason">Reason (optional)</Label>
                <Textarea
                  id="reject-reason"
                  placeholder="e.g. Bio contains inappropriate content"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  rows={3}
                />
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setRejectTarget(null)
                    setRejectReason('')
                  }}
                  disabled={actionLoading}
                >
                  Cancel
                </Button>
                <Button variant="destructive" onClick={handleReject} disabled={actionLoading}>
                  {actionLoading ? 'Rejecting…' : 'Confirm Reject'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  )
}
