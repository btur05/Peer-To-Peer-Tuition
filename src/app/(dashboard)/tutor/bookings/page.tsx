import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatDateTime, canCancelLesson } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import type { Lesson } from "@/types";
import AcceptBookingButton from "@/components/booking/AcceptBookingButton";
import CancelLessonButton from "@/components/booking/CancelLessonButton";

export default async function TutorBookingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: lessons } = await supabase
    .from("lessons")
    .select("*, student:student_id(full_name)")
    .eq("tutor_id", user.id)
    .order("scheduled_at", { ascending: true });

  const pending = lessons?.filter((l) => l.status === "pending") ?? [];
  const upcoming = lessons?.filter((l) => l.status === "confirmed" && new Date(l.scheduled_at) >= new Date()) ?? [];
  const past = lessons?.filter((l) => l.status === "completed" || l.status === "cancelled") ?? [];

  const Section = ({
    title,
    items,
  }: {
    title: string;
    items: (Lesson & { student?: { full_name: string } })[];
  }) => (
    <section className="space-y-3">
      <h3 className="font-semibold text-gray-900">{title}</h3>
      {items.length > 0 ? (
        items.map((lesson) => {
          const cancellable = canCancelLesson(lesson.scheduled_at) &&
            ["pending", "confirmed"].includes(lesson.status);
          return (
            <div key={lesson.id} className="card p-4 flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">{lesson.subject}</p>
                <p className="text-sm text-gray-500">{lesson.student?.full_name}</p>
                <p className="text-xs text-gray-400 mt-1">
                  {formatDateTime(lesson.scheduled_at)} &bull; {lesson.duration_minutes} min
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    lesson.status === "confirmed" ? "success" :
                    lesson.status === "pending" ? "warning" :
                    lesson.status === "cancelled" ? "danger" : "default"
                  }
                >
                  {lesson.status}
                </Badge>
                {lesson.status === "pending" && (
                  <AcceptBookingButton lessonId={lesson.id} />
                )}
                {cancellable && <CancelLessonButton lessonId={lesson.id} />}
              </div>
            </div>
          );
        })
      ) : (
        <p className="text-sm text-gray-500 card p-6 text-center">No lessons in this category.</p>
      )}
    </section>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Bookings</h2>
        <p className="text-gray-500 mt-1">Manage all your lesson bookings.</p>
      </div>
      <Section title={`Pending Approval (${pending.length})`} items={pending} />
      <Section title="Upcoming Confirmed" items={upcoming} />
      <Section title="Past & Cancelled" items={past} />
    </div>
  );
}
