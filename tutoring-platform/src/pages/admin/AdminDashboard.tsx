import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import type { AdminLog } from '../../types/database'
import { cn } from '../../lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Separator } from '../../components/ui/separator'
import {
  Users,
  BookOpen,
  DollarSign,
  GraduationCap,
  Activity,
  ArrowRight,
  CheckCircle,
  XCircle,
  UserPlus,
  CalendarCheck,
} from 'lucide-react'
import { formatDistanceToNow, parseISO } from 'date-fns'

interface LogEntry {
  id: string
  actor_id: string
  action: string
  target_id: string | null
  metadata: Record<string, unknown> | null
  created_at: string
  actor?: { full_name: string }
  isNew?: boolean
}

interface Stats {
  totalUsers: number
  totalTutors: number
  totalBookings: number
  revenueEstimate: number
}

function getActionStyle(action: string): { bg: string; text: string; icon: React.ReactNode } {
  const lower = action.toLowerCase()
  if (lower.includes('booking') || lower.includes('book')) {
    return { bg: 'bg-blue-50 border-blue-200', text: 'text-blue-700', icon: <CalendarCheck className="h-3.5 w-3.5" /> }
  }
  if (lower.includes('cancel')) {
    return { bg: 'bg-red-50 border-red-200', text: 'text-red-700', icon: <XCircle className="h-3.5 w-3.5" /> }
  }
  if (lower.includes('register') || lower.includes('signup') || lower.includes('sign_up') || lower.includes('created user')) {
    return { bg: 'bg-green-50 border-green-200', text: 'text-green-700', icon: <UserPlus className="h-3.5 w-3.5" /> }
  }
  if (lower.includes('approve') || lower.includes('verified')) {
    return { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', icon: <CheckCircle className="h-3.5 w-3.5" /> }
  }
  if (lower.includes('reject') || lower.includes('deactivate')) {
    return { bg: 'bg-orange-50 border-orange-200', text: 'text-orange-700', icon: <XCircle className="h-3.5 w-3.5" /> }
  }
  return { bg: 'bg-gray-50 border-gray-200', text: 'text-gray-700', icon: <Activity className="h-3.5 w-3.5" /> }
}

export default function AdminDashboard() {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [stats, setStats] = useState<Stats>({ totalUsers: 0, totalTutors: 0, totalBookings: 0, revenueEstimate: 0 })
  const [loadingStats, setLoadingStats] = useState(true)
  const newLogIds = useRef<Set<string>>(new Set())

  useEffect(() => {
    fetchStats()
    fetchLogs()

    const channel = supabase
      .channel('admin_logs_realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'admin_logs' },
        async (payload) => {
          const newLog = payload.new as AdminLog
          // Fetch actor profile for the new log
          const { data: actor } = await supabase
            .from('profiles')
            .select('full_name')
            .eq('id', newLog.actor_id)
            .single()

          const entry: LogEntry = { ...newLog, actor: actor ?? undefined, isNew: true }
          newLogIds.current.add(newLog.id)

          setLogs((prev) => [entry, ...prev].slice(0, 20))

          // Remove animation flag after transition
          setTimeout(() => {
            newLogIds.current.delete(newLog.id)
            setLogs((prev) => prev.map((l) => (l.id === newLog.id ? { ...l, isNew: false } : l)))
          }, 1500)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  async function fetchStats() {
    setLoadingStats(true)
    const [usersRes, tutorsRes, bookingsRes, tutorRatesRes] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('tutor_profiles').select('user_id', { count: 'exact', head: true }),
      supabase.from('bookings').select('id', { count: 'exact', head: true }),
      supabase
        .from('bookings')
        .select('slot:availability_slots(start_time, end_time), tutor:profiles!bookings_tutor_id_fkey(id), tutor_profile:tutor_profiles!bookings_tutor_id_fkey(hourly_rate)')
        .eq('status', 'completed'),
    ])

    // Estimate revenue: sum of (duration_hours * hourly_rate) for completed bookings
    let revenueEstimate = 0
    if (tutorRatesRes.data) {
      for (const booking of tutorRatesRes.data as unknown as Array<{
        slot: { start_time: string; end_time: string } | null
        tutor_profile: { hourly_rate: number } | null
      }>) {
        if (booking.slot && booking.tutor_profile) {
          const start = new Date(booking.slot.start_time)
          const end = new Date(booking.slot.end_time)
          const hours = (end.getTime() - start.getTime()) / (1000 * 60 * 60)
          revenueEstimate += hours * booking.tutor_profile.hourly_rate
        }
      }
    }

    setStats({
      totalUsers: usersRes.count ?? 0,
      totalTutors: tutorsRes.count ?? 0,
      totalBookings: bookingsRes.count ?? 0,
      revenueEstimate,
    })
    setLoadingStats(false)
  }

  async function fetchLogs() {
    const { data } = await supabase
      .from('admin_logs')
      .select('*, actor:profiles!admin_logs_actor_id_fkey(full_name)')
      .order('created_at', { ascending: false })
      .limit(20)
    if (data) {
      setLogs(data as LogEntry[])
    }
  }

  const statCards = [
    {
      title: 'Total Users',
      value: stats.totalUsers,
      icon: <Users className="h-5 w-5 text-blue-500" />,
      bg: 'bg-blue-50',
      link: '/admin/users',
    },
    {
      title: 'Total Tutors',
      value: stats.totalTutors,
      icon: <GraduationCap className="h-5 w-5 text-purple-500" />,
      bg: 'bg-purple-50',
      link: '/admin/tutors',
    },
    {
      title: 'Total Bookings',
      value: stats.totalBookings,
      icon: <BookOpen className="h-5 w-5 text-green-500" />,
      bg: 'bg-green-50',
      link: '/admin/stats',
    },
    {
      title: 'Revenue (Est.)',
      value: `£${stats.revenueEstimate.toFixed(0)}`,
      icon: <DollarSign className="h-5 w-5 text-yellow-500" />,
      bg: 'bg-yellow-50',
      link: '/admin/stats',
    },
  ]

  const quickLinks = [
    { label: 'Manage Tutors', href: '/admin/tutors', description: 'Verify, activate and manage tutors' },
    { label: 'Pending Approvals', href: '/admin/approvals', description: 'Review tutor profile change requests' },
    { label: 'Statistics', href: '/admin/stats', description: 'Revenue, lessons and performance charts' },
    { label: 'Users', href: '/admin/users', description: 'Browse and manage all user accounts' },
  ]

  return (
    <div className="space-y-8 p-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-1">Platform overview and real-time activity</p>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <Link to={card.link} key={card.title}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{card.title}</p>
                    <p className="text-2xl font-bold mt-1">
                      {loadingStats ? (
                        <span className="inline-block h-7 w-16 bg-muted animate-pulse rounded" />
                      ) : (
                        card.value
                      )}
                    </p>
                  </div>
                  <div className={cn('p-3 rounded-full', card.bg)}>{card.icon}</div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Real-time activity log */}
        <div className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Activity className="h-4 w-4 text-muted-foreground" />
                Live Activity Feed
              </CardTitle>
              <Badge variant="secondary" className="text-xs">
                Last 20 entries
              </Badge>
            </CardHeader>
            <Separator />
            <CardContent className="pt-4 max-h-[520px] overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-center text-muted-foreground text-sm py-12">No activity recorded yet.</p>
              ) : (
                <ul className="space-y-2">
                  {logs.map((log) => {
                    const style = getActionStyle(log.action)
                    return (
                      <li
                        key={log.id}
                        className={cn(
                          'flex items-start gap-3 rounded-md border px-3 py-2.5 text-sm transition-all duration-700',
                          style.bg,
                          log.isNew && 'ring-2 ring-offset-1 ring-blue-400 scale-[1.01]'
                        )}
                      >
                        <span className={cn('mt-0.5 shrink-0', style.text)}>{style.icon}</span>
                        <div className="flex-1 min-w-0">
                          <span className={cn('font-medium', style.text)}>
                            {log.actor?.full_name ?? 'System'}
                          </span>{' '}
                          <span className="text-foreground/80">{log.action}</span>
                          {log.metadata && Object.keys(log.metadata).length > 0 && (
                            <span className="ml-1 text-muted-foreground text-xs">
                              ({Object.entries(log.metadata).map(([k, v]) => `${k}: ${v}`).join(', ')})
                            </span>
                          )}
                        </div>
                        <time className="shrink-0 text-xs text-muted-foreground whitespace-nowrap">
                          {formatDistanceToNow(parseISO(log.created_at), { addSuffix: true })}
                        </time>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Quick links */}
        <div>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">Quick Links</CardTitle>
            </CardHeader>
            <Separator />
            <CardContent className="pt-4 space-y-2">
              {quickLinks.map((link) => (
                <Link key={link.href} to={link.href}>
                  <div className="flex items-center justify-between rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer group">
                    <div>
                      <p className="text-sm font-medium group-hover:text-primary transition-colors">{link.label}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{link.description}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
