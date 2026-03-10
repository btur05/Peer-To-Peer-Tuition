import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { formatDateTime, formatCurrency } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import { Calendar, Users, CalendarPlus, BookOpen } from "lucide-react";
import type { Lesson } from "@/types";

export default async function ParentDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Children
  const { data: links } = await supabase
    .from("parent_student_links")
    .select("student_id, student:student_id(full_name)")
    .eq("parent_id", user.id);

  const studentIds = links?.map((l) => l.student_id) ?? [];

  // Upcoming lessons for all children
  const { data: upcomingLessons } = studentIds.length
    ? await supabase
        .from("lessons")
        .select(`
          *,
          tutor:tutor_id(full_name),
          student:student_id(full_name)
        `)
        .in("student_id", studentIds)
        .in("status", ["pending", "confirmed"])
        .gte("scheduled_at", new Date().toISOString())
        .order("scheduled_at", { ascending: true })
        .limit(10)
    : { data: [] };

  // Total spent this month
  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const { data: payments } = await supabase
    .from("payments")
    .select("amount_pence")
    .eq("payer_id", user.id)
    .eq("status", "paid")
    .gte("paid_at", firstOfMonth.toISOString());

  const totalSpent = payments?.reduce((sum, p) => sum + p.amount_pence, 0) ?? 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Parent Dashboard</h2>
        <p className="text-gray-500 mt-1">
          Manage your children&apos;s tutoring sessions.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Children", value: links?.length ?? 0, icon: Users, href: "/parent/children", color: "text-brand-600 bg-brand-50" },
          { label: "Upcoming Lessons", value: upcomingLessons?.length ?? 0, icon: Calendar, href: "/parent/history", color: "text-green-600 bg-green-50" },
          { label: "Spent This Month", value: formatCurrency(totalSpent), icon: BookOpen, href: "/parent/billing", color: "text-purple-600 bg-purple-50" },
          { label: "Book a Lesson", value: "+", icon: CalendarPlus, href: "/parent/book", color: "text-amber-600 bg-amber-50" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className="card p-4 flex items-center gap-3 hover:shadow-md transition-shadow"
            >
              <div className={`rounded-xl p-2.5 ${stat.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                <p className="text-xs text-gray-500">{stat.label}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Children quick view */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-900">Your Children</h3>
          <Link href="/parent/children" className="text-xs text-brand-600 hover:underline">
            Manage
          </Link>
        </div>
        {links && links.length > 0 ? (
          <div className="flex flex-wrap gap-3">
            {links.map((link) => (
              <div
                key={link.student_id}
                className="flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-2"
              >
                <div className="h-7 w-7 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-semibold text-xs">
                  {((link.student as { full_name?: string })?.full_name ?? "?").charAt(0).toUpperCase()}
                </div>
                <span className="text-sm font-medium text-gray-900">
                  {(link.student as { full_name?: string })?.full_name}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-6">
            <p className="text-sm text-gray-500 mb-3">
              No children linked yet.
            </p>
            <Link href="/parent/children" className="btn-primary text-sm">
              Link a child
            </Link>
          </div>
        )}
      </div>

      {/* Upcoming lessons */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-900">Upcoming Lessons</h3>
          <Link href="/parent/book" className="btn-primary text-xs py-1.5">
            + Book Lesson
          </Link>
        </div>
        {upcomingLessons && upcomingLessons.length > 0 ? (
          <div className="space-y-3">
            {upcomingLessons.map(
              (lesson: Lesson & { tutor?: { full_name: string }; student?: { full_name: string } }) => (
                <div
                  key={lesson.id}
                  className="flex items-center justify-between rounded-lg border border-gray-100 p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">{lesson.subject}</p>
                    <p className="text-xs text-gray-500">
                      {lesson.student?.full_name} with {lesson.tutor?.full_name}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {formatDateTime(lesson.scheduled_at)}
                    </p>
                  </div>
                  <Badge variant={lesson.status === "confirmed" ? "success" : "warning"}>
                    {lesson.status}
                  </Badge>
                </div>
              )
            )}
          </div>
        ) : (
          <p className="text-sm text-gray-500 text-center py-6">
            No upcoming lessons. Book one now!
          </p>
        )}
      </div>
    </div>
  );
}
