import { useEffect, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  MessageSquare,
  BookOpen,
  CalendarPlus,
  History,
  Star,
  Clock,
  Calendar,
  User,
  Users,
  CheckCircle,
  UserCog,
  Activity,
  LogOut,
  Menu,
  X,
  CreditCard,
  Package,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/authStore'
import { cn } from '../../lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar'
import { Button } from '../ui/button'
import { Separator } from '../ui/separator'
import type { UserRole } from '../../types/database'

interface NavItem {
  label: string
  to: string
  icon: React.ElementType
}

const navItems: Record<UserRole, NavItem[]> = {
  student: [
    { label: 'Dashboard', to: '/student', icon: LayoutDashboard },
    { label: 'Chat', to: '/student/chat', icon: MessageSquare },
    { label: 'Resources', to: '/student/resources', icon: BookOpen },
  ],
  parent: [
    { label: 'Dashboard', to: '/parent', icon: LayoutDashboard },
    { label: 'Book Lessons', to: '/parent/book', icon: CalendarPlus },
    { label: 'History & Reviews', to: '/parent/history', icon: History },
    { label: 'Messages', to: '/parent/chat', icon: MessageSquare },
  ],
  tutor: [
    { label: 'Dashboard', to: '/tutor', icon: LayoutDashboard },
    { label: 'Availability', to: '/tutor/availability', icon: Clock },
    { label: 'Bookings', to: '/tutor/bookings', icon: Calendar },
    { label: 'Messages', to: '/tutor/chat', icon: MessageSquare },
    { label: 'Profile', to: '/tutor/profile', icon: User },
    { label: 'Reviews', to: '/tutor/reviews', icon: Star },
    // Stripe Connect: tutors connect their account here to receive payments
    { label: 'Payment Account', to: '/tutor/connect', icon: CreditCard },
  ],
  admin: [
    { label: 'Dashboard', to: '/admin', icon: LayoutDashboard },
    { label: 'Tutors', to: '/admin/tutors', icon: Users },
    { label: 'Approvals', to: '/admin/approvals', icon: CheckCircle },
    { label: 'Users', to: '/admin/users', icon: UserCog },
    { label: 'Messages', to: '/admin/chat', icon: MessageSquare },
    { label: 'Logs', to: '/admin/stats', icon: Activity },
    // Stripe Connect: admins create products linked to connected tutors
    { label: 'Products', to: '/admin/products', icon: Package },
  ],
}

interface SidebarProps {
  role: UserRole
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

// Routes accessible to tutors while pending approval.
// Payment Account is included so tutors can complete Stripe onboarding
// in parallel with their TutorConnect application approval.
const TUTOR_PENDING_ROUTES = ['/tutor', '/tutor/chat', '/tutor/connect']

function SidebarContent({
  role,
  onNavigate,
}: {
  role: UserRole
  onNavigate?: () => void
}) {
  const { profile, signOut } = useAuthStore()
  const navigate = useNavigate()
  const [tutorApproved, setTutorApproved] = useState<boolean | null>(null)

  useEffect(() => {
    if (role !== 'tutor' || !profile?.id) return
    supabase
      .from('tutor_profiles')
      .select('application_status')
      .eq('user_id', profile.id)
      .single()
      .then(({ data }) => {
        setTutorApproved(data?.application_status === 'approved')
      })
  }, [role, profile?.id])

  const allItems = navItems[role] ?? []
  const items =
    role === 'tutor' && tutorApproved === false
      ? allItems.filter((item) => TUTOR_PENDING_ROUTES.includes(item.to))
      : allItems

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center gap-2 px-4 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 shrink-0">
          <BookOpen className="h-5 w-5 text-white" />
        </div>
        <span className="text-lg font-bold text-gray-900">TutorConnect</span>
      </div>

      <Separator />

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </NavLink>
          )
        })}
      </nav>

      <Separator />

      {/* User section */}
      <div className="px-3 py-4 space-y-3">
        {/* Avatar + name */}
        <div className="flex items-center gap-3 px-1">
          <Avatar className="h-9 w-9 shrink-0">
            <AvatarImage
              src={profile?.avatar_url ?? undefined}
              alt={profile?.full_name ?? 'User'}
            />
            <AvatarFallback className="bg-blue-100 text-blue-700 text-xs font-semibold">
              {profile?.full_name ? getInitials(profile.full_name) : '?'}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-gray-900">
              {profile?.full_name ?? 'User'}
            </p>
            <p className="truncate text-xs text-gray-500 capitalize">{role}</p>
          </div>
        </div>

        {/* Sign out */}
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-3 text-gray-600 hover:text-red-600 hover:bg-red-50"
          onClick={handleSignOut}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Sign out
        </Button>
      </div>
    </div>
  )
}

export default function Sidebar({ role }: SidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const closeMobile = () => setMobileOpen(false)

  return (
    <>
      {/* ── Mobile toggle button ── */}
      <button
        type="button"
        aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        onClick={() => setMobileOpen((prev) => !prev)}
        className="fixed top-4 left-4 z-50 flex h-9 w-9 items-center justify-center rounded-md border border-gray-200 bg-white shadow-sm lg:hidden"
      >
        {mobileOpen ? (
          <X className="h-5 w-5 text-gray-600" />
        ) : (
          <Menu className="h-5 w-5 text-gray-600" />
        )}
      </button>

      {/* ── Mobile overlay ── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={closeMobile}
          aria-hidden="true"
        />
      )}

      {/* ── Mobile drawer ── */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-60 border-r border-gray-200 bg-white transition-transform duration-200 lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <SidebarContent role={role} onNavigate={closeMobile} />
      </aside>

      {/* ── Desktop fixed sidebar ── */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col border-r border-gray-200 bg-white">
        <SidebarContent role={role} />
      </aside>
    </>
  )
}
