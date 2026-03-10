import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatDateTime } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import type { Lesson } from "@/types";
import { Video, Clock } from "lucide-react";

export default async function StudentLessonsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: lessons } = await supabase
    .from("lessons")
    .select(`
      *,
      tutor:tutor_id(full_name, avatar_url)
    `)
    .eq("student_id", user.id)
    .order("scheduled_at", { ascending: false });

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

  const upcoming = lessons?.filter(
    (l) =>
      ["pending", "confirmed"].includes(l.status) &&
      new Date(l.scheduled_at) >= new Date()
  ) ?? [];

  const past = lessons?.filter(
    (l) =>
      l.status === "completed" ||
      new Date(l.scheduled_at) < new Date()
  ) ?? [];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">My Lessons</h2>
        <p className="text-gray-500 mt-1">View all your upcoming and past lessons.</p>
      </div>

      {/* Upcoming */}
      <section>
        <h3 className="font-semibold text-gray-900 mb-4">Upcoming</h3>
        {upcoming.length > 0 ? (
          <div className="space-y-3">
            {upcoming.map((lesson: Lesson & { tutor?: { full_name: string } }) => (
              <div key={lesson.id} className="card p-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="rounded-xl bg-brand-50 p-3">
                    <Video className="h-5 w-5 text-brand-600" />
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">{lesson.subject}</p>
                    <p className="text-sm text-gray-500">with {lesson.tutor?.full_name}</p>
                    <div className="flex items-center gap-1 mt-1 text-xs text-gray-400">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(lesson.scheduled_at)} &bull; {lesson.duration_minutes} min
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {statusBadge(lesson.status)}
                  {lesson.status === "confirmed" && lesson.video_room_url && (
                    <a
                      href={lesson.video_room_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary text-xs py-1.5"
                    >
                      Join Lesson
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="card p-8 text-center text-gray-500">
            No upcoming lessons scheduled.
          </div>
        )}
      </section>

      {/* Past */}
      <section>
        <h3 className="font-semibold text-gray-900 mb-4">Past Lessons</h3>
        {past.length > 0 ? (
          <div className="space-y-3">
            {past.map((lesson: Lesson & { tutor?: { full_name: string } }) => (
              <div
                key={lesson.id}
                className="card p-4 flex items-center justify-between opacity-75"
              >
                <div className="flex items-center gap-4">
                  <div className="rounded-xl bg-gray-100 p-3">
                    <Video className="h-5 w-5 text-gray-500" />
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">{lesson.subject}</p>
                    <p className="text-sm text-gray-500">with {lesson.tutor?.full_name}</p>
                    <p className="text-xs text-gray-400 mt-1">
                      {formatDateTime(lesson.scheduled_at)} &bull; {lesson.duration_minutes} min
                    </p>
                  </div>
                </div>
                {statusBadge(lesson.status)}
              </div>
            ))}
          </div>
        ) : (
          <div className="card p-8 text-center text-gray-500">
            No past lessons yet.
          </div>
        )}
      </section>
    </div>
  );
}
