import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '../../components/ui/dialog'
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '../../components/ui/tabs'
import { Avatar, AvatarFallback, AvatarImage } from '../../components/ui/avatar'
import { Separator } from '../../components/ui/separator'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import { Plus, Search, ExternalLink, ShieldOff, ShieldCheck } from 'lucide-react'
import type { UserRole } from '../../types/database'
import { format, parseISO } from 'date-fns'

interface UserRow {
  id: string
  full_name: string
  role: UserRole
  avatar_url: string | null
  created_at: string
  // Only for tutors
  is_active?: boolean
}

const ROLE_VARIANT: Record<UserRole, 'default' | 'secondary' | 'success' | 'warning'> = {
  admin: 'default',
  tutor: 'secondary',
  student: 'success',
  parent: 'warning',
}

const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'Admin',
  tutor: 'Tutor',
  student: 'Student',
  parent: 'Parent',
}

type TabValue = 'all' | 'student' | 'parent' | 'tutor'

export default function AdminUsers() {
  const { profile: adminProfile } = useAuthStore()
  const { toast } = useToast()

  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<TabValue>('all')

  // Create user dialog
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    email: '',
    password: '',
    fullName: '',
    role: 'student' as UserRole,
  })
  const [createLoading, setCreateLoading] = useState(false)

  // View profile dialog
  const [viewUser, setViewUser] = useState<UserRow | null>(null)

  useEffect(() => {
    fetchUsers()
  }, [])

  async function fetchUsers() {
    setLoading(true)

    const { data: profiles, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, avatar_url, created_at')
      .order('created_at', { ascending: false })

    if (error) {
      toast({ title: 'Error loading users', description: error.message, variant: 'destructive' })
      setLoading(false)
      return
    }

    // Fetch tutor is_active status
    const tutorIds = (profiles ?? []).filter((p) => p.role === 'tutor').map((p) => p.id)
    let tutorActiveMap: Record<string, boolean> = {}

    if (tutorIds.length > 0) {
      const { data: tutorData } = await supabase
        .from('tutor_profiles')
        .select('user_id, is_active')
        .in('user_id', tutorIds)

      tutorActiveMap = Object.fromEntries((tutorData ?? []).map((t) => [t.user_id, t.is_active]))
    }

    const rows: UserRow[] = (profiles ?? []).map((p) => ({
      id: p.id,
      full_name: p.full_name,
      role: p.role as UserRole,
      avatar_url: p.avatar_url,
      created_at: p.created_at,
      is_active: p.role === 'tutor' ? (tutorActiveMap[p.id] ?? true) : undefined,
    }))

    setUsers(rows)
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

  async function handleToggleTutorActive(user: UserRow) {
    const newValue = !user.is_active
    const { error } = await supabase
      .from('tutor_profiles')
      .update({ is_active: newValue })
      .eq('user_id', user.id)

    if (error) {
      toast({ title: 'Error updating tutor', description: error.message, variant: 'destructive' })
      return
    }

    await logAdminAction(
      newValue ? 'Activated tutor account' : 'Deactivated tutor account',
      user.id,
      { name: user.full_name }
    )

    toast({
      title: newValue ? 'Tutor activated' : 'Tutor deactivated',
      description: `${user.full_name} is now ${newValue ? 'active' : 'inactive'}.`,
    })

    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, is_active: newValue } : u)))
  }

  async function handleCreateUser() {
    const { email, password, fullName, role } = createForm
    if (!email || !password || !fullName) {
      toast({ title: 'All fields are required', variant: 'destructive' })
      return
    }
    setCreateLoading(true)

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName, role } },
    })

    if (error || !data.user) {
      toast({
        title: 'Sign up failed',
        description: error?.message ?? 'Unknown error',
        variant: 'destructive',
      })
      setCreateLoading(false)
      return
    }

    const userId = data.user.id

    const { error: profileErr } = await supabase.from('profiles').upsert({
      id: userId,
      role,
      full_name: fullName,
      avatar_url: null,
    })

    if (profileErr) {
      toast({ title: 'Error creating profile', description: profileErr.message, variant: 'destructive' })
      setCreateLoading(false)
      return
    }

    if (role === 'tutor') {
      await supabase.from('tutor_profiles').upsert({
        user_id: userId,
        bio: null,
        subjects: [],
        hourly_rate: 0,
        is_verified: false,
        is_active: true,
        pending_changes: null,
      })
    }

    await logAdminAction('Admin created new user account', userId, { email, role, name: fullName })
    toast({ title: 'User created', description: `${fullName} (${ROLE_LABEL[role]}) has been created.` })

    setCreateForm({ email: '', password: '', fullName: '', role: 'student' })
    setCreateOpen(false)
    setCreateLoading(false)
    fetchUsers()
  }

  function initials(name: string) {
    return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
  }

  function filterUsers(tab: TabValue, query: string): UserRow[] {
    return users.filter((u) => {
      if (tab !== 'all' && u.role !== tab) return false
      if (query) {
        const q = query.toLowerCase()
        return u.full_name.toLowerCase().includes(q) || u.role.includes(q)
      }
      return true
    })
  }

  function UsersTable({ rows }: { rows: UserRow[] }) {
    if (loading) {
      return (
        <div className="flex items-center justify-center py-16">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      )
    }
    if (rows.length === 0) {
      return (
        <p className="text-center text-muted-foreground text-sm py-16">No users found.</p>
      )
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40">
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">User</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Role</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Joined</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
              <th className="text-right px-4 py-3 font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((user) => (
              <tr key={user.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={user.avatar_url ?? undefined} />
                      <AvatarFallback className="text-xs">{initials(user.full_name)}</AvatarFallback>
                    </Avatar>
                    <span className="font-medium truncate max-w-[200px]">{user.full_name}</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Badge variant={ROLE_VARIANT[user.role]} className="text-xs">
                    {ROLE_LABEL[user.role]}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {format(parseISO(user.created_at), 'd MMM yyyy')}
                </td>
                <td className="px-4 py-3">
                  {user.role === 'tutor' ? (
                    <Badge variant={user.is_active ? 'success' : 'destructive'} className="text-xs">
                      {user.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs text-muted-foreground">
                      —
                    </Badge>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1.5 text-xs"
                      onClick={() => setViewUser(user)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      View
                    </Button>
                    {user.role === 'tutor' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className={cn(
                          'h-7 gap-1.5 text-xs',
                          user.is_active
                            ? 'border-red-300 text-red-600 hover:bg-red-50'
                            : 'border-green-300 text-green-600 hover:bg-green-50'
                        )}
                        onClick={() => handleToggleTutorActive(user)}
                      >
                        {user.is_active ? (
                          <>
                            <ShieldOff className="h-3 w-3" /> Deactivate
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-3 w-3" /> Activate
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  const tabs: { value: TabValue; label: string }[] = [
    { value: 'all', label: `All (${users.length})` },
    { value: 'student', label: `Students (${users.filter((u) => u.role === 'student').length})` },
    { value: 'parent', label: `Parents (${users.filter((u) => u.role === 'parent').length})` },
    { value: 'tutor', label: `Tutors (${users.filter((u) => u.role === 'tutor').length})` },
  ]

  return (
    <div className="space-y-8 p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">User Management</h1>
          <p className="text-muted-foreground text-sm mt-1">Browse, manage and create user accounts</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Create User
        </Button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name or role…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabValue)}>
        <TabsList className="w-full max-w-lg">
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="flex-1 text-xs sm:text-sm">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {tabs.map((t) => (
          <TabsContent key={t.value} value={t.value}>
            <Card>
              <CardContent className="p-0">
                <UsersTable rows={filterUsers(t.value, search)} />
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>

      {/* Create User Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create New User</DialogTitle>
            <DialogDescription>
              Create a new account. The user will receive an email confirmation to verify their address.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cu-name">Full Name</Label>
              <Input
                id="cu-name"
                placeholder="John Smith"
                value={createForm.fullName}
                onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cu-email">Email</Label>
              <Input
                id="cu-email"
                type="email"
                placeholder="john@example.com"
                value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cu-password">Password</Label>
              <Input
                id="cu-password"
                type="password"
                placeholder="Min 6 characters"
                value={createForm.password}
                onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cu-role">Role</Label>
              <Select
                value={createForm.role}
                onValueChange={(v) => setCreateForm((f) => ({ ...f, role: v as UserRole }))}
              >
                <SelectTrigger id="cu-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="student">Student</SelectItem>
                  <SelectItem value="parent">Parent</SelectItem>
                  <SelectItem value="tutor">Tutor</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createLoading}>
              Cancel
            </Button>
            <Button onClick={handleCreateUser} disabled={createLoading}>
              {createLoading ? 'Creating…' : 'Create User'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View profile dialog */}
      <Dialog open={!!viewUser} onOpenChange={(open) => !open && setViewUser(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>User Profile</DialogTitle>
          </DialogHeader>
          {viewUser && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar className="h-14 w-14">
                  <AvatarImage src={viewUser.avatar_url ?? undefined} />
                  <AvatarFallback className="text-lg">{initials(viewUser.full_name)}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-semibold text-base">{viewUser.full_name}</p>
                  <Badge variant={ROLE_VARIANT[viewUser.role]} className="mt-1 text-xs">
                    {ROLE_LABEL[viewUser.role]}
                  </Badge>
                </div>
              </div>
              <Separator />
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">User ID</span>
                  <span className="font-mono text-xs truncate max-w-[180px]">{viewUser.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Joined</span>
                  <span>{format(parseISO(viewUser.created_at), 'd MMM yyyy')}</span>
                </div>
                {viewUser.role === 'tutor' && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Status</span>
                    <Badge variant={viewUser.is_active ? 'success' : 'destructive'} className="text-xs">
                      {viewUser.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewUser(null)}>
              Close
            </Button>
            {viewUser?.role === 'tutor' && (
              <Button
                variant={viewUser.is_active ? 'destructive' : 'default'}
                onClick={() => {
                  handleToggleTutorActive(viewUser)
                  setViewUser((prev) => prev ? { ...prev, is_active: !prev.is_active } : null)
                }}
              >
                {viewUser.is_active ? 'Deactivate Tutor' : 'Activate Tutor'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
