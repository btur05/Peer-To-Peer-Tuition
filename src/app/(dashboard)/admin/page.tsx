import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { formatCurrency, timeAgo } from "@/lib/utils";
import { Users, BookOpen, TrendingUp, Clock, CheckCircle, AlertCircle } from "lucide-react";
import Badge from "@/components/ui/Badge";

export default async function AdminDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Key stats
  const [
    { count: totalStudents },
    { count: totalParents },
    { count: totalTutors },
    { count: pendingTutors },
    { count: totalLessons },
    { count: completedLessons },
    { data: revenueData },
    { data: recentLogs },
  ] = await Promise.all([
    supabase.from("profiles").select("*", { count: "exact", head: true }).eq("role", "student"),
    supabase.from("profiles").select("*", { count: "exact", head: true }).eq("role", "parent"),
    supabase.from("tutor_profiles").select("*", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("tutor_profiles").select("*", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("lessons").select("*", { count: "exact", head: true }),
    supabase.from("lessons").select("*", { count: "exact", head: true }).eq("status", "completed"),
    supabase.from("payments").select("amount_pence, platform_fee_pence").eq("status", "paid"),
    supabase
      .from("admin_logs")
      .select("*, actor:actor_id(full_name)")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const totalRevenue = revenueData?.reduce((s, p) => s + p.amount_pence, 0) ?? 0;
  const platformRevenue = revenueData?.reduce((s, p) => s + p.platform_fee_pence, 0) ?? 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Admin Overview</h2>
        <p className="text-gray-500 mt-1">Platform-wide statistics and activity.</p>
      </div>

      {/* Alert: pending tutors */}
      {(pendingTutors ?? 0) > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600" />
            <p className="text-sm font-medium text-amber-900">
              {pendingTutors} tutor application{pendingTutors !== 1 ? "s" : ""} awaiting review
            </p>
          </div>
          <Link href="/admin/tutors?status=pending" className="btn-primary text-xs py-1.5">
            Review Now
          </Link>
        </div>
      )}

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Students", value: totalStudents ?? 0, icon: Users, color: "text-brand-600 bg-brand-50", href: "/admin/stats" },
          { label: "Parents", value: totalParents ?? 0, icon: Users, color: "text-purple-600 bg-purple-50", href: "/admin/stats" },
          { label: "Active Tutors", value: totalTutors ?? 0, icon: BookOpen, color: "text-green-600 bg-green-50", href: "/admin/tutors" },
          { label: "Total Lessons", value: totalLessons ?? 0, icon: CheckCircle, color: "text-blue-600 bg-blue-50", href: "/admin/stats" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.label} href={stat.href} className="card p-4 flex items-center gap-3 hover:shadow-md transition-shadow">
              <div className={`rounded-xl p-2.5 ${stat.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{stat.value.toLocaleString()}</p>
                <p className="text-xs text-gray-500">{stat.label}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Revenue cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="h-4 w-4 text-green-600" />
            <p className="text-sm font-medium text-gray-600">Total GMV</p>
          </div>
          <p className="text-3xl font-bold text-gray-900">{formatCurrency(totalRevenue)}</p>
          <p className="text-xs text-gray-400 mt-1">Gross lesson value</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="h-4 w-4 text-brand-600" />
            <p className="text-sm font-medium text-gray-600">Platform Revenue</p>
          </div>
          <p className="text-3xl font-bold text-gray-900">{formatCurrency(platformRevenue)}</p>
          <p className="text-xs text-gray-400 mt-1">10% platform fee</p>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle className="h-4 w-4 text-purple-600" />
            <p className="text-sm font-medium text-gray-600">Completion Rate</p>
          </div>
          <p className="text-3xl font-bold text-gray-900">
            {totalLessons
              ? Math.round(((completedLessons ?? 0) / totalLessons) * 100)
              : 0}%
          </p>
          <p className="text-xs text-gray-400 mt-1">
            {completedLessons} of {totalLessons} lessons
          </p>
        </div>
      </div>

      {/* Recent activity */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-900">Recent Activity</h3>
          <Link href="/admin/logs" className="text-xs text-brand-600 hover:underline">
            View all logs
          </Link>
        </div>
        {recentLogs && recentLogs.length > 0 ? (
          <div className="space-y-2">
            {recentLogs.map((log) => (
              <div key={log.id} className="flex items-start justify-between gap-4 py-2 border-b border-gray-50 last:border-0">
                <div className="flex items-start gap-3">
                  <Clock className="h-4 w-4 text-gray-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm text-gray-900">
                      <span className="font-medium">
                        {(log.actor as { full_name?: string })?.full_name ?? "System"}
                      </span>{" "}
                      <span className="text-gray-600">
                        {log.action.replace(/_/g, " ")}
                      </span>
                    </p>
                  </div>
                </div>
                <span className="text-xs text-gray-400 flex-shrink-0">
                  {timeAgo(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 text-center py-6">No activity yet.</p>
        )}
      </div>
    </div>
  );
}
