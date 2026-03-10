import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatCurrency } from "@/lib/utils";
import { TrendingUp, Users, BookOpen, Star } from "lucide-react";

export default async function AdminStatsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [
    { count: students },
    { count: parents },
    { count: tutors },
    { count: totalLessons },
    { count: completedLessons },
    { count: cancelledLessons },
    { data: payments },
    { data: topTutors },
  ] = await Promise.all([
    supabase.from("profiles").select("*", { count: "exact", head: true }).eq("role", "student"),
    supabase.from("profiles").select("*", { count: "exact", head: true }).eq("role", "parent"),
    supabase.from("tutor_profiles").select("*", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("lessons").select("*", { count: "exact", head: true }),
    supabase.from("lessons").select("*", { count: "exact", head: true }).eq("status", "completed"),
    supabase.from("lessons").select("*", { count: "exact", head: true }).eq("status", "cancelled"),
    supabase.from("payments").select("amount_pence, platform_fee_pence").eq("status", "paid"),
    supabase
      .from("tutor_profiles")
      .select("user_id, total_lessons, average_rating, total_reviews, profile:profile_id(full_name)")
      .eq("status", "approved")
      .order("total_lessons", { ascending: false })
      .limit(10),
  ]);

  const totalRevenue = payments?.reduce((s, p) => s + p.amount_pence, 0) ?? 0;
  const platformRevenue = payments?.reduce((s, p) => s + p.platform_fee_pence, 0) ?? 0;

  const StatCard = ({
    label,
    value,
    sub,
    icon: Icon,
    color,
  }: {
    label: string;
    value: string | number;
    sub?: string;
    icon: React.ElementType;
    color: string;
  }) => (
    <div className="card p-5">
      <div className={`inline-flex rounded-xl p-2.5 mb-3 ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
      <p className="text-3xl font-bold text-gray-900">{value}</p>
      <p className="text-sm font-medium text-gray-700 mt-0.5">{label}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Platform Statistics</h2>
        <p className="text-gray-500 mt-1">Overview of platform performance.</p>
      </div>

      {/* User stats */}
      <section>
        <h3 className="font-semibold text-gray-900 mb-4">Users</h3>
        <div className="grid sm:grid-cols-3 gap-4">
          <StatCard label="Students" value={students ?? 0} icon={Users} color="text-brand-600 bg-brand-50" />
          <StatCard label="Parents" value={parents ?? 0} icon={Users} color="text-purple-600 bg-purple-50" />
          <StatCard label="Active Tutors" value={tutors ?? 0} icon={BookOpen} color="text-green-600 bg-green-50" />
        </div>
      </section>

      {/* Lesson stats */}
      <section>
        <h3 className="font-semibold text-gray-900 mb-4">Lessons</h3>
        <div className="grid sm:grid-cols-3 gap-4">
          <StatCard
            label="Total Lessons"
            value={totalLessons ?? 0}
            icon={BookOpen}
            color="text-blue-600 bg-blue-50"
          />
          <StatCard
            label="Completed"
            value={completedLessons ?? 0}
            sub={`${totalLessons ? Math.round(((completedLessons ?? 0) / totalLessons) * 100) : 0}% completion rate`}
            icon={TrendingUp}
            color="text-green-600 bg-green-50"
          />
          <StatCard
            label="Cancelled"
            value={cancelledLessons ?? 0}
            sub={`${totalLessons ? Math.round(((cancelledLessons ?? 0) / totalLessons) * 100) : 0}% cancellation rate`}
            icon={TrendingUp}
            color="text-red-600 bg-red-50"
          />
        </div>
      </section>

      {/* Revenue stats */}
      <section>
        <h3 className="font-semibold text-gray-900 mb-4">Revenue</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <StatCard
            label="Total GMV"
            value={formatCurrency(totalRevenue)}
            sub="Gross merchandise value"
            icon={TrendingUp}
            color="text-green-600 bg-green-50"
          />
          <StatCard
            label="Platform Revenue"
            value={formatCurrency(platformRevenue)}
            sub="10% platform fee"
            icon={TrendingUp}
            color="text-brand-600 bg-brand-50"
          />
        </div>
      </section>

      {/* Top tutors */}
      <section>
        <h3 className="font-semibold text-gray-900 mb-4">Top Tutors by Lessons</h3>
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">#</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Tutor</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Lessons</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Rating</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Reviews</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {topTutors?.map((tutor, i) => (
                <tr key={tutor.user_id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-400 font-medium">{i + 1}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {(tutor.profile as { full_name?: string })?.full_name ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{tutor.total_lessons}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {tutor.average_rating.toFixed(1)}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{tutor.total_reviews}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
