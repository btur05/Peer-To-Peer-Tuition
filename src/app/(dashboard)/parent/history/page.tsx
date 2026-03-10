import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatDateTime, formatCurrency, canCancelLesson } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import type { Lesson } from "@/types";
import CancelLessonButton from "@/components/booking/CancelLessonButton";
import ReviewButton from "@/components/reviews/ReviewButton";

export default async function ParentHistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: links } = await supabase
    .from("parent_student_links")
    .select("student_id")
    .eq("parent_id", user.id);

  const studentIds = links?.map((l) => l.student_id) ?? [];

  const { data: lessons } = studentIds.length
    ? await supabase
        .from("lessons")
        .select(`
          *,
          tutor:tutor_id(full_name, user_id),
          student:student_id(full_name),
          payment:payments(amount_pence, status)
        `)
        .in("student_id", studentIds)
        .order("scheduled_at", { ascending: false })
    : { data: [] };

  const { data: reviews } = await supabase
    .from("reviews")
    .select("lesson_id")
    .eq("parent_id", user.id);

  const reviewedLessonIds = new Set(reviews?.map((r) => r.lesson_id) ?? []);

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
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Lesson History</h2>
        <p className="text-gray-500 mt-1">
          All bookings for your children.{" "}
          <span className="text-xs text-amber-600">
            Cancellations must be made at least 24 hours before the lesson.
          </span>
        </p>
      </div>

      {lessons && lessons.length > 0 ? (
        <div className="space-y-3">
          {lessons.map(
            (lesson: Lesson & {
              tutor?: { full_name: string; user_id: string };
              student?: { full_name: string };
              payment?: { amount_pence: number; status: string } | null;
            }) => {
              const cancellable =
                canCancelLesson(lesson.scheduled_at) &&
                ["pending", "confirmed"].includes(lesson.status);
              const reviewable =
                lesson.status === "completed" &&
                !reviewedLessonIds.has(lesson.id);

              return (
                <div key={lesson.id} className="card p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-gray-900">{lesson.subject}</p>
                        {statusBadge(lesson.status)}
                      </div>
                      <p className="text-sm text-gray-500 mt-0.5">
                        {lesson.student?.full_name} &bull; with {lesson.tutor?.full_name}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        {formatDateTime(lesson.scheduled_at)} &bull;{" "}
                        {lesson.duration_minutes} min
                      </p>
                      {lesson.payment && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          {formatCurrency(lesson.payment.amount_pence)} &bull;{" "}
                          <span className="capitalize">{lesson.payment.status}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col gap-2 items-end">
                      {cancellable && (
                        <CancelLessonButton lessonId={lesson.id} />
                      )}
                      {reviewable && lesson.tutor && (
                        <ReviewButton
                          lessonId={lesson.id}
                          tutorId={lesson.tutor.user_id}
                          studentId={lesson.student_id}
                          parentId={user.id}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
      ) : (
        <div className="card p-12 text-center text-gray-500">
          No lessons booked yet.
        </div>
      )}
    </div>
  );
}
