import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { formatDateTime, formatDate } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import { Calendar, MessageSquare, BookOpen, ClipboardList, Video } from "lucide-react";
import type { Lesson } from "@/types";

export default async function StudentDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  // Upcoming lessons
  const { data: lessons } = await supabase
    .from("lessons")
    .select(`
      *,
      tutor:tutor_id (
        full_name,
        avatar_url,
        tutor_profile:tutor_profiles(headline, hourly_rate)
      )
    `)
    .eq("student_id", user.id)
    .in("status", ["pending", "confirmed"])
    .gte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(5);

  // Pending homework
  const { data: homework } = await supabase
    .from("homework")
    .select("*")
    .eq("student_id", user.id)
    .eq("submitted", false)
    .order("due_date", { ascending: true })
    .limit(5);

  // Unread messages count
  const { count: unreadCount } = await supabase
    .from("chat_messages")
    .select("*", { count: "exact", head: true })
    .neq("sender_id", user.id)
    .eq("is_read", false)
    .in(
      "room_id",
      (
        await supabase
          .from("chat_rooms")
          .select("id")
          .eq("student_id", user.id)
      ).data?.map((r) => r.id) ?? []
    );

  const statusBadge = (status: Lesson["status"]) => {
    const map: Record<Lesson["status"], { label: string; variant: "success" | "warning" | "info" | "danger" | "default" }> = {
      confirmed: { label: "Confirmed", variant: "success" },
      pending: { label: "Pending", variant: "warning" },
      cancelled: { label: "Cancelled", variant: "danger" },
      completed: { label: "Completed", variant: "default" },
      rescheduled: { label: "Rescheduled", variant: "info" },
    };
    const { label, variant } = map[status];
    return <Badge variant={variant}>{label}</Badge>;
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Welcome */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Welcome back!</h2>
        <p className="text-gray-500 mt-1">Here&apos;s what&apos;s happening with your lessons today.</p>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Upcoming Lessons", value: lessons?.length ?? 0, icon: Calendar, href: "/student/lessons", color: "text-brand-600 bg-brand-50" },
          { label: "Unread Messages", value: unreadCount ?? 0, icon: MessageSquare, href: "/student/chat", color: "text-green-600 bg-green-50" },
          { label: "Pending Homework", value: homework?.length ?? 0, icon: ClipboardList, href: "/student/homework", color: "text-amber-600 bg-amber-50" },
          { label: "Resources", value: "View", icon: BookOpen, href: "/student/resources", color: "text-purple-600 bg-purple-50" },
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

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Upcoming lessons */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Upcoming Lessons</h3>
            <Link href="/student/lessons" className="text-xs text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {lessons && lessons.length > 0 ? (
            <div className="space-y-3">
              {lessons.map((lesson: Lesson & { tutor?: { full_name: string } }) => (
                <div
                  key={lesson.id}
                  className="flex items-start justify-between rounded-lg border border-gray-100 p-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-brand-50 p-2">
                      <Video className="h-4 w-4 text-brand-600" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{lesson.subject}</p>
                      <p className="text-xs text-gray-500">with {lesson.tutor?.full_name}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {formatDateTime(lesson.scheduled_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {statusBadge(lesson.status)}
                    {lesson.status === "confirmed" && lesson.video_room_url && (
                      <a
                        href={lesson.video_room_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-brand-600 hover:underline"
                      >
                        Join
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center py-6">
              No upcoming lessons. Ask your parent to book one!
            </p>
          )}
        </div>

        {/* Pending homework */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Pending Homework</h3>
            <Link href="/student/homework" className="text-xs text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {homework && homework.length > 0 ? (
            <div className="space-y-3">
              {homework.map((hw) => (
                <div
                  key={hw.id}
                  className="flex items-start justify-between rounded-lg border border-gray-100 p-3"
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-amber-50 p-2">
                      <ClipboardList className="h-4 w-4 text-amber-600" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{hw.title}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Due {formatDate(hw.due_date)}
                      </p>
                    </div>
                  </div>
                  <Badge variant="warning">Pending</Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center py-6">
              No pending homework. Great job!
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
