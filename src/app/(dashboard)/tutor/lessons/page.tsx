import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatDateTime } from "@/lib/utils";
import type { Lesson } from "@/types";
import { Video, ExternalLink } from "lucide-react";
import Badge from "@/components/ui/Badge";
import CompleteButton from "@/components/booking/CompleteButton";

export default async function TutorLessonsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const now = new Date().toISOString();

  const { data: lessons } = await supabase
    .from("lessons")
    .select("*, student:student_id(full_name)")
    .eq("tutor_id", user.id)
    .eq("status", "confirmed")
    .order("scheduled_at", { ascending: true });

  const now2 = new Date();
  const live = lessons?.filter((l) => {
    const start = new Date(l.scheduled_at);
    const end = new Date(start.getTime() + l.duration_minutes * 60000 + 900000); // +15 min grace
    return start <= now2 && end >= now2;
  }) ?? [];

  const upcoming = lessons?.filter((l) => new Date(l.scheduled_at) > now2) ?? [];
  void now;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Lessons</h2>
        <p className="text-gray-500 mt-1">Join and manage your confirmed lessons.</p>
      </div>

      {live.length > 0 && (
        <section>
          <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-green-500 animate-pulse" />
            Live Now
          </h3>
          <div className="space-y-3">
            {live.map((lesson: Lesson & { student?: { full_name: string } }) => (
              <div
                key={lesson.id}
                className="card p-4 border-green-200 bg-green-50 flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-gray-900">{lesson.subject}</p>
                  <p className="text-sm text-gray-600">{lesson.student?.full_name}</p>
                  <p className="text-xs text-gray-400">{formatDateTime(lesson.scheduled_at)}</p>
                </div>
                <div className="flex gap-2">
                  {lesson.video_room_url && (
                    <a
                      href={lesson.video_room_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary"
                    >
                      <Video className="h-4 w-4" />
                      Join Lesson
                    </a>
                  )}
                  <CompleteButton lessonId={lesson.id} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="font-semibold text-gray-900 mb-3">Upcoming</h3>
        {upcoming.length > 0 ? (
          <div className="space-y-3">
            {upcoming.map((lesson: Lesson & { student?: { full_name: string } }) => (
              <div key={lesson.id} className="card p-4 flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900">{lesson.subject}</p>
                  <p className="text-sm text-gray-500">{lesson.student?.full_name}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {formatDateTime(lesson.scheduled_at)} &bull; {lesson.duration_minutes} min
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="success">Confirmed</Badge>
                  {lesson.video_room_url && (
                    <a
                      href={lesson.video_room_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary text-xs"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Room
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="card p-8 text-center text-gray-500">
            No upcoming lessons.
          </div>
        )}
      </section>
    </div>
  );
}
