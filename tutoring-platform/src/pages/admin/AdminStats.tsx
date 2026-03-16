import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { Separator } from '../../components/ui/separator'
import { Avatar, AvatarFallback, AvatarImage } from '../../components/ui/avatar'
import { useToast } from '../../hooks/use-toast'
import { Star, TrendingUp, Users, BookOpen } from 'lucide-react'
import { subDays, format, parseISO, startOfDay, eachDayOfInterval } from 'date-fns'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  BarChart,
  Bar,
} from 'recharts'

type DateRange = '7' | '30' | '90'

interface DailyRevenue {
  date: string
  revenue: number
}

interface StatusCount {
  name: string
  value: number
}

interface TutorStat {
  user_id: string
  full_name: string
  avatar_url: string | null
  lesson_count: number
  avg_rating: number | null
  revenue: number
}

interface StudentStat {
  user_id: string
  full_name: string
  avatar_url: string | null
  lessons_attended: number
}

interface BookingWithDetails {
  id: string
  status: string
  created_at: string
  tutor_id: string
  student_id: string
  slot: { start_time: string; end_time: string } | null
  tutor_profile: { hourly_rate: number } | null
}

const PIE_COLORS: Record<string, string> = {
  pending: '#f59e0b',
  confirmed: '#3b82f6',
  completed: '#10b981',
  cancelled: '#ef4444',
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export default function AdminStats() {
  const { toast } = useToast()
  const [range, setRange] = useState<DateRange>('30')
  const [loading, setLoading] = useState(true)

  const [dailyRevenue, setDailyRevenue] = useState<DailyRevenue[]>([])
  const [statusCounts, setStatusCounts] = useState<StatusCount[]>([])
  const [tutorStats, setTutorStats] = useState<TutorStat[]>([])
  const [studentStats, setStudentStats] = useState<StudentStat[]>([])

  useEffect(() => {
    fetchAll()
  }, [range])

  async function fetchAll() {
    setLoading(true)
    try {
      await Promise.all([fetchRevenueAndStatus(), fetchTutorStats(), fetchStudentStats()])
    } catch (e) {
      toast({ title: 'Error loading statistics', description: String(e), variant: 'destructive' })
    }
    setLoading(false)
  }

  async function fetchRevenueAndStatus() {
    const days = parseInt(range)
    const since = subDays(new Date(), days).toISOString()

    const { data, error } = await supabase
      .from('bookings')
      .select(
        'id, status, created_at, tutor_id, student_id, slot:availability_slots!bookings_slot_id_fkey(start_time, end_time), tutor_profile:tutor_profiles!bookings_tutor_id_fkey(hourly_rate)'
      )
      .gte('created_at', since)

    if (error) throw error

    const bookings = (data ?? []) as unknown as BookingWithDetails[]

    // Build daily revenue map for completed bookings
    const days_arr = eachDayOfInterval({ start: subDays(new Date(), days - 1), end: new Date() })
    const revenueMap: Record<string, number> = {}
    days_arr.forEach((d) => {
      revenueMap[format(d, 'yyyy-MM-dd')] = 0
    })

    const counts: Record<string, number> = { pending: 0, confirmed: 0, completed: 0, cancelled: 0 }

    for (const b of bookings) {
      const statusKey = b.status as keyof typeof counts
      if (statusKey in counts) counts[statusKey]++

      if (b.status === 'completed' && b.slot && b.tutor_profile) {
        const dateKey = format(startOfDay(parseISO(b.created_at)), 'yyyy-MM-dd')
        if (dateKey in revenueMap) {
          const start = new Date(b.slot.start_time)
          const end = new Date(b.slot.end_time)
          const hours = (end.getTime() - start.getTime()) / (1000 * 60 * 60)
          revenueMap[dateKey] += hours * b.tutor_profile.hourly_rate
        }
      }
    }

    setDailyRevenue(
      Object.entries(revenueMap).map(([date, revenue]) => ({
        date: format(parseISO(date), days <= 7 ? 'EEE d' : days <= 30 ? 'dd MMM' : 'MMM d'),
        revenue: Math.round(revenue * 100) / 100,
      }))
    )

    setStatusCounts(
      Object.entries(counts)
        .filter(([, v]) => v > 0)
        .map(([name, value]) => ({ name: STATUS_LABELS[name] ?? name, value }))
    )
  }

  async function fetchTutorStats() {
    const days = parseInt(range)
    const since = subDays(new Date(), days).toISOString()

    const { data: tutors, error: tErr } = await supabase
      .from('tutor_profiles')
      .select('user_id, hourly_rate, profile:profiles!tutor_profiles_user_id_fkey(full_name, avatar_url)')

    if (tErr) throw tErr

    const stats: TutorStat[] = await Promise.all(
      (tutors ?? []).map(async (tutor) => {
        const [bookingsRes, reviewsRes] = await Promise.all([
          supabase
            .from('bookings')
            .select('slot:availability_slots!bookings_slot_id_fkey(start_time, end_time)')
            .eq('tutor_id', tutor.user_id)
            .eq('status', 'completed')
            .gte('created_at', since),
          supabase
            .from('reviews')
            .select('rating')
            .eq('tutor_id', tutor.user_id),
        ])

        const completedBookings = bookingsRes.data ?? []
        let revenue = 0
        for (const b of completedBookings as unknown as Array<{ slot: { start_time: string; end_time: string } | null }>) {
          if (b.slot) {
            const hours = (new Date(b.slot.end_time).getTime() - new Date(b.slot.start_time).getTime()) / (1000 * 60 * 60)
            revenue += hours * tutor.hourly_rate
          }
        }

        const ratings = (reviewsRes.data ?? []).map((r) => r.rating)
        const avg = ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null

        const profile = tutor.profile as unknown as { full_name: string; avatar_url: string | null } | null

        return {
          user_id: tutor.user_id,
          full_name: profile?.full_name ?? 'Unknown',
          avatar_url: profile?.avatar_url ?? null,
          lesson_count: completedBookings.length,
          avg_rating: avg,
          revenue: Math.round(revenue * 100) / 100,
        }
      })
    )

    setTutorStats(stats.sort((a, b) => b.lesson_count - a.lesson_count))
  }

  async function fetchStudentStats() {
    const days = parseInt(range)
    const since = subDays(new Date(), days).toISOString()

    const { data: bookings, error } = await supabase
      .from('bookings')
      .select('student_id')
      .eq('status', 'completed')
      .gte('created_at', since)

    if (error) throw error

    // Count per student
    const countMap: Record<string, number> = {}
    for (const b of bookings ?? []) {
      countMap[b.student_id] = (countMap[b.student_id] ?? 0) + 1
    }

    if (Object.keys(countMap).length === 0) {
      setStudentStats([])
      return
    }

    const { data: profiles, error: pErr } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url')
      .in('id', Object.keys(countMap))

    if (pErr) throw pErr

    const stats: StudentStat[] = (profiles ?? []).map((p) => ({
      user_id: p.id,
      full_name: p.full_name,
      avatar_url: p.avatar_url,
      lessons_attended: countMap[p.id] ?? 0,
    }))

    setStudentStats(stats.sort((a, b) => b.lessons_attended - a.lessons_attended))
  }

  function initials(name: string) {
    return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
  }

  const totalRevenue = dailyRevenue.reduce((sum, d) => sum + d.revenue, 0)
  const totalLessons = statusCounts.find((s) => s.name === 'Completed')?.value ?? 0

  const barData = tutorStats.slice(0, 10).map((t) => ({
    name: t.full_name.split(' ')[0],
    revenue: t.revenue,
    lessons: t.lesson_count,
  }))

  return (
    <div className="space-y-8 p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Statistics</h1>
          <p className="text-muted-foreground text-sm mt-1">Platform performance and revenue analytics</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Date range:</span>
          <Select value={range} onValueChange={(v) => setRange(v as DateRange)}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Revenue</p>
                <p className="text-2xl font-bold mt-1">
                  {loading ? <span className="inline-block h-7 w-20 bg-muted animate-pulse rounded" /> : `£${totalRevenue.toFixed(2)}`}
                </p>
              </div>
              <div className="p-3 rounded-full bg-green-50">
                <TrendingUp className="h-5 w-5 text-green-500" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Completed Lessons</p>
                <p className="text-2xl font-bold mt-1">
                  {loading ? <span className="inline-block h-7 w-16 bg-muted animate-pulse rounded" /> : totalLessons}
                </p>
              </div>
              <div className="p-3 rounded-full bg-blue-50">
                <BookOpen className="h-5 w-5 text-blue-500" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Active Students</p>
                <p className="text-2xl font-bold mt-1">
                  {loading ? <span className="inline-block h-7 w-12 bg-muted animate-pulse rounded" /> : studentStats.length}
                </p>
              </div>
              <div className="p-3 rounded-full bg-purple-50">
                <Users className="h-5 w-5 text-purple-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Revenue line chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Daily Revenue (Completed Lessons)</CardTitle>
        </CardHeader>
        <Separator />
        <CardContent className="pt-6">
          {loading ? (
            <div className="h-60 bg-muted/30 animate-pulse rounded-md" />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={dailyRevenue} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `£${v}`}
                />
                <Tooltip
                  formatter={(value: unknown) => [`£${Number(value).toFixed(2)}`, 'Revenue']}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Lessons by status pie chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">Lessons by Status</CardTitle>
          </CardHeader>
          <Separator />
          <CardContent className="pt-6">
            {loading ? (
              <div className="h-60 bg-muted/30 animate-pulse rounded-md" />
            ) : statusCounts.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-16">No data for this period.</p>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={statusCounts}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={95}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {statusCounts.map((entry) => {
                      const key = Object.keys(STATUS_LABELS).find(
                        (k) => STATUS_LABELS[k] === entry.name
                      )
                      return (
                        <Cell
                          key={entry.name}
                          fill={key ? PIE_COLORS[key] : '#94a3b8'}
                        />
                      )
                    })}
                  </Pie>
                  <Tooltip
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={(value: unknown, name: any) => [value, name] as any}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                  />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Top tutors bar chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">Top Tutors by Revenue</CardTitle>
          </CardHeader>
          <Separator />
          <CardContent className="pt-6">
            {loading ? (
              <div className="h-60 bg-muted/30 animate-pulse rounded-md" />
            ) : barData.length === 0 ? (
              <p className="text-center text-muted-foreground text-sm py-16">No completed lessons yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={barData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `£${v}`}
                  />
                  <Tooltip
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={((value: unknown, name: string | undefined) => [
                      name === 'revenue' ? `£${Number(value).toFixed(2)}` : value,
                      name === 'revenue' ? 'Revenue' : 'Lessons',
                    ]) as any}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '12px' }}
                  />
                  <Legend iconType="rect" iconSize={8} wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="revenue" fill="#6366f1" radius={[4, 4, 0, 0]} name="Revenue" />
                  <Bar dataKey="lessons" fill="#a5b4fc" radius={[4, 4, 0, 0]} name="Lessons" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Per-tutor stats table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Per-Tutor Breakdown</CardTitle>
        </CardHeader>
        <Separator />
        <CardContent className="p-0">
          {loading ? (
            <div className="h-40 bg-muted/30 animate-pulse m-4 rounded-md" />
          ) : tutorStats.length === 0 ? (
            <p className="text-center text-muted-foreground text-sm py-10">No tutor data available.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40">
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Tutor</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Lessons</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Avg Rating</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Est. Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {tutorStats.map((t) => (
                    <tr key={t.user_id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-7 w-7 shrink-0">
                            <AvatarImage src={t.avatar_url ?? undefined} />
                            <AvatarFallback className="text-xs">{initials(t.full_name)}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium">{t.full_name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">{t.lesson_count}</td>
                      <td className="px-4 py-3">
                        {t.avg_rating != null ? (
                          <span className="flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                            {t.avg_rating.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-green-700">£{t.revenue.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Per-student stats table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Per-Student Attendance</CardTitle>
        </CardHeader>
        <Separator />
        <CardContent className="p-0">
          {loading ? (
            <div className="h-40 bg-muted/30 animate-pulse m-4 rounded-md" />
          ) : studentStats.length === 0 ? (
            <p className="text-center text-muted-foreground text-sm py-10">No completed lessons in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40">
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Student</th>
                    <th className="text-left px-4 py-3 font-medium text-muted-foreground">Completed Lessons</th>
                  </tr>
                </thead>
                <tbody>
                  {studentStats.map((s) => (
                    <tr key={s.user_id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar className="h-7 w-7 shrink-0">
                            <AvatarImage src={s.avatar_url ?? undefined} />
                            <AvatarFallback className="text-xs">{initials(s.full_name)}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium">{s.full_name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="secondary" className="text-xs">
                          {s.lessons_attended} lesson{s.lessons_attended !== 1 ? 's' : ''}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
