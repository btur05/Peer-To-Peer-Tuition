import { useEffect, useState, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Upload, X, AlertTriangle, CheckCircle, User } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import { Textarea } from '../../components/ui/textarea'
import { Badge } from '../../components/ui/badge'
import { Separator } from '../../components/ui/separator'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import type { TutorProfile as TutorProfileType } from '../../types/database'

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

const profileSchema = z.object({
  bio: z.string().max(1000, 'Bio must be under 1000 characters').optional(),
  hourly_rate: z
    .number()
    .min(0, 'Rate cannot be negative')
    .max(500, 'Rate seems too high'),
})

type ProfileFormValues = z.infer<typeof profileSchema>

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TutorProfile() {
  const { profile } = useAuthStore()
  const { toast } = useToast()

  const [tutorProfile, setTutorProfile] = useState<TutorProfileType | null>(null)
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState<string | null>(null)
  const [subjects, setSubjects] = useState<string[]>([])
  const [subjectInput, setSubjectInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [stagedAvatarPath, setStagedAvatarPath] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { bio: '', hourly_rate: 0 },
  })

  // ---------------------------------------------------------------------------
  // Load profile
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (profile?.id) fetchProfile()
  }, [profile?.id])

  async function fetchProfile() {
    setLoading(true)
    const { data, error } = await supabase
      .from('tutor_profiles')
      .select('*')
      .eq('user_id', profile!.id)
      .single()

    if (error) {
      toast({ title: 'Error', description: 'Failed to load profile.', variant: 'destructive' })
      setLoading(false)
      return
    }

    setTutorProfile(data)
    setSubjects(data.subjects ?? [])
    setCurrentAvatarUrl(profile?.avatar_url ?? null)
    reset({
      bio: data.bio ?? '',
      hourly_rate: data.hourly_rate ?? 0,
    })
    setLoading(false)
  }

  // ---------------------------------------------------------------------------
  // Subjects tag input
  // ---------------------------------------------------------------------------

  function handleSubjectKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      addSubject()
    }
  }

  function addSubject() {
    const trimmed = subjectInput.trim()
    if (!trimmed) return
    if (subjects.map((s) => s.toLowerCase()).includes(trimmed.toLowerCase())) {
      toast({ title: 'Duplicate', description: 'That subject is already added.' })
      return
    }
    setSubjects((prev) => [...prev, trimmed])
    setSubjectInput('')
  }

  function removeSubject(subject: string) {
    setSubjects((prev) => prev.filter((s) => s !== subject))
  }

  // ---------------------------------------------------------------------------
  // Avatar upload
  // ---------------------------------------------------------------------------

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const MAX_MB = 2
    if (file.size > MAX_MB * 1024 * 1024) {
      toast({
        title: 'File too large',
        description: `Avatar must be under ${MAX_MB}MB.`,
        variant: 'destructive',
      })
      return
    }

    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please upload an image file.', variant: 'destructive' })
      return
    }

    // Local preview
    const objectUrl = URL.createObjectURL(file)
    setAvatarPreview(objectUrl)

    setAvatarUploading(true)
    try {
      const ext = file.name.split('.').pop()
      const filePath = `${profile!.id}/avatar-${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true })

      if (uploadError) throw uploadError

      setStagedAvatarPath(filePath)
      toast({ title: 'Avatar uploaded', description: 'It will be applied when you save your profile.' })
    } catch {
      toast({ title: 'Upload failed', description: 'Could not upload avatar.', variant: 'destructive' })
      setAvatarPreview(null)
    } finally {
      setAvatarUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function getAvatarPublicUrl(path: string): string {
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    return data.publicUrl
  }

  // ---------------------------------------------------------------------------
  // Submit — stage changes as pending_changes
  // ---------------------------------------------------------------------------

  async function onSubmit(values: ProfileFormValues) {
    if (!profile?.id) return
    setSaving(true)
    try {
      const pending: Record<string, unknown> = {
        bio: values.bio ?? null,
        subjects,
        hourly_rate: values.hourly_rate,
      }

      if (stagedAvatarPath) {
        pending.avatar_url = getAvatarPublicUrl(stagedAvatarPath)
      }

      const { error } = await supabase
        .from('tutor_profiles')
        .update({ pending_changes: pending })
        .eq('user_id', profile.id)

      if (error) throw error

      toast({
        title: 'Changes submitted',
        description: 'Your profile updates are awaiting admin approval.',
      })
      await fetchProfile()
    } catch {
      toast({ title: 'Error', description: 'Failed to submit changes.', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  // ---------------------------------------------------------------------------
  // Derived values
  // ---------------------------------------------------------------------------

  const hasPendingChanges =
    tutorProfile?.pending_changes !== null &&
    tutorProfile?.pending_changes !== undefined &&
    Object.keys(tutorProfile.pending_changes).length > 0

  const displayAvatarUrl =
    avatarPreview ??
    currentAvatarUrl ??
    null

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm">Loading profile…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">My Profile</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Changes are submitted for admin review before going live.
        </p>
      </div>

      {/* Pending changes banner */}
      {hasPendingChanges && (
        <div className="flex items-start gap-3 rounded-lg border border-yellow-300 bg-yellow-50 px-4 py-3 text-yellow-800">
          <AlertTriangle className="h-5 w-5 mt-0.5 shrink-0" />
          <div>
            <p className="font-medium text-sm">Pending changes awaiting approval</p>
            <p className="text-xs mt-0.5">
              An admin will review your submitted changes. Your live profile remains unchanged until approved.
            </p>
          </div>
        </div>
      )}

      {/* Verification badge */}
      {tutorProfile?.is_verified && (
        <div className="flex items-center gap-2 text-green-700">
          <CheckCircle className="h-4 w-4" />
          <span className="text-sm font-medium">Verified Tutor</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Avatar */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Profile Photo</CardTitle>
            <CardDescription>A photo helps students and parents recognise you.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-5">
            <div className="relative h-20 w-20 shrink-0">
              {displayAvatarUrl ? (
                <img
                  src={displayAvatarUrl}
                  alt="Avatar"
                  className="h-20 w-20 rounded-full object-cover border"
                />
              ) : (
                <div className="h-20 w-20 rounded-full border bg-muted flex items-center justify-center">
                  <User className="h-8 w-8 text-muted-foreground" />
                </div>
              )}
              {avatarUploading && (
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-2"
                disabled={avatarUploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                {avatarUploading ? 'Uploading…' : 'Upload Photo'}
              </Button>
              <p className="text-xs text-muted-foreground">JPG, PNG or WebP. Max 2 MB.</p>
              {stagedAvatarPath && (
                <p className="text-xs text-yellow-700 font-medium">New photo staged — save to submit.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Separator />

        {/* Bio */}
        <div className="space-y-1.5">
          <Label htmlFor="bio">Bio</Label>
          <Textarea
            id="bio"
            placeholder="Tell students and parents about yourself, your experience, and your teaching style…"
            rows={5}
            className={cn(errors.bio && 'border-destructive')}
            {...register('bio')}
          />
          {errors.bio && <p className="text-xs text-destructive">{errors.bio.message}</p>}
        </div>

        {/* Subjects */}
        <div className="space-y-1.5">
          <Label>Subjects</Label>
          <div className="flex flex-wrap gap-2 min-h-[36px] rounded-md border px-3 py-2 focus-within:ring-2 focus-within:ring-ring">
            {subjects.map((subject) => (
              <Badge key={subject} variant="secondary" className="gap-1 pr-1.5">
                {subject}
                <button
                  type="button"
                  onClick={() => removeSubject(subject)}
                  className="ml-0.5 rounded hover:text-destructive focus:outline-none"
                  aria-label={`Remove ${subject}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
            <input
              type="text"
              value={subjectInput}
              onChange={(e) => setSubjectInput(e.target.value)}
              onKeyDown={handleSubjectKeyDown}
              placeholder={subjects.length === 0 ? 'Type a subject and press Enter…' : 'Add another…'}
              className="flex-1 min-w-[120px] bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <p className="text-xs text-muted-foreground">Press Enter or click Add to add a subject.</p>
          {subjectInput.trim() && (
            <Button type="button" size="sm" variant="outline" onClick={addSubject}>
              Add "{subjectInput.trim()}"
            </Button>
          )}
        </div>

        {/* Hourly rate */}
        <div className="space-y-1.5">
          <Label htmlFor="hourly_rate">Hourly Rate (£)</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">£</span>
            <Input
              id="hourly_rate"
              type="number"
              step="0.01"
              min="0"
              max="500"
              className={cn('pl-7', errors.hourly_rate && 'border-destructive')}
              {...register('hourly_rate', { valueAsNumber: true })}
            />
          </div>
          {errors.hourly_rate && (
            <p className="text-xs text-destructive">{errors.hourly_rate.message}</p>
          )}
        </div>

        {/* Current live values (read-only info) */}
        {tutorProfile && (
          <Card className="bg-muted/40 border-dashed">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Currently Live on Your Profile
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>
                <span className="font-medium">Bio: </span>
                <span className="text-muted-foreground">
                  {tutorProfile.bio ? tutorProfile.bio.slice(0, 120) + (tutorProfile.bio.length > 120 ? '…' : '') : 'Not set'}
                </span>
              </div>
              <div>
                <span className="font-medium">Subjects: </span>
                <span className="text-muted-foreground">
                  {tutorProfile.subjects.length > 0 ? tutorProfile.subjects.join(', ') : 'None'}
                </span>
              </div>
              <div>
                <span className="font-medium">Rate: </span>
                <span className="text-muted-foreground">£{tutorProfile.hourly_rate}/hr</span>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={saving || avatarUploading} className="min-w-[160px]">
            {saving ? 'Submitting…' : 'Submit for Review'}
          </Button>
        </div>
      </form>
    </div>
  )
}
