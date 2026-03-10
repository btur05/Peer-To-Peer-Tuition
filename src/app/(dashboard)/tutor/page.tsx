import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { formatDateTime, formatCurrency } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import { Calendar, MessageSquare, Star, TrendingUp, Clock } from "lucide-react";
import type { Lesson } from "@/types";
import AcceptBookingButton from "@/components/booking/AcceptBookingButton";

export default async function TutorDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: tutorProfile } = await supabase
    .from("tutor_profiles")
    .select("*")
    .eq("user_id", user.id)
    .single();

  if (!tutorProfile) redirect("/login");

  // Pending bookings awaiting acceptance
  const { data: pendingLessons } = await supabase
    .from("lessons")
    .select("*, student:student_id(full_name)")
    .eq("tutor_id", user.id)
    .eq("status", "pending")
    .order("scheduled_at", { ascending: true });

  // Upcoming confirmed lessons
  const { data: upcomingLessons } = await supabase
    .from("lessons")
    .select("*, student:student_id(full_name)")
    .eq("tutor_id", user.id)
    .eq("status", "confirmed")
    .gte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(5);

  // Revenue this month
  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const { data: monthPayments } = await supabase
    .from("payments")
    .select("amount_pence, platform_fee_pence")
    .eq("tutor_id", user.id)
    .eq("status", "paid")
    .gte("paid_at", firstOfMonth.toISOString());

  const grossRevenue = monthPayments?.reduce((s, p) => s + p.amount_pence, 0) ?? 0;
  const netRevenue =
    monthPayments?.reduce((s, p) => s + p.amount_pence - p.platform_fee_pence, 0) ?? 0;

  // Recent reviews
  const { data: reviews } = await supabase
    .from("reviews")
    .select("*, parent:parent_id(full_name)")
    .eq("tutor_id", user.id)
    .order("created_at", { ascending: false })
    .limit(3);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {tutorProfile.status !== "approved" && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
          <Clock className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-amber-900">Profile under review</p>
            <p className="text-sm text-amber-700 mt-0.5">
              Your tutor profile is being reviewed by our admin team. You&apos;ll be
              notified once approved.
            </p>
          </div>
        </div>
      )}

      <div>
        <h2 className="text-2xl font-bold text-gray-900">Welcome back!</h2>
        <p className="text-gray-500 mt-1">Here&apos;s your overview for today.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Lessons", value: tutorProfile.total_lessons, icon: Calendar, color: "text-brand-600 bg-brand-50" },
          { label: "Pending Bookings", value: pendingLessons?.length ?? 0, icon: Clock, color: "text-amber-600 bg-amber-50" },
          { label: "Avg Rating", value: `${tutorProfile.average_rating.toFixed(1)} ★`, icon: Star, color: "text-yellow-600 bg-yellow-50" },
          { label: "Revenue (month)", value: formatCurrency(netRevenue), icon: TrendingUp, color: "text-green-600 bg-green-50" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="card p-4 flex items-center gap-3">
              <div className={`rounded-xl p-2.5 ${stat.color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                <p className="text-xs text-gray-500">{stat.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Pending bookings */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">
              Pending Bookings
              {pendingLessons && pendingLessons.length > 0 && (
                <span className="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-xs text-white">
                  {pendingLessons.length}
                </span>
              )}
            </h3>
            <Link href="/tutor/bookings" className="text-xs text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {pendingLessons && pendingLessons.length > 0 ? (
            <div className="space-y-3">
              {pendingLessons.map((lesson: Lesson & { student?: { full_name: string } }) => (
                <div key={lesson.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{lesson.subject}</p>
                      <p className="text-xs text-gray-500">
                        {lesson.student?.full_name}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {formatDateTime(lesson.scheduled_at)} &bull;{" "}
                        {lesson.duration_minutes} min
                      </p>
                    </div>
                    <AcceptBookingButton lessonId={lesson.id} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center py-6">
              No pending bookings.
            </p>
          )}
        </div>

        {/* Upcoming lessons */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Upcoming Lessons</h3>
            <Link href="/tutor/lessons" className="text-xs text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {upcomingLessons && upcomingLessons.length > 0 ? (
            <div className="space-y-3">
              {upcomingLessons.map((lesson: Lesson & { student?: { full_name: string } }) => (
                <div key={lesson.id} className="flex items-center justify-between rounded-lg border border-gray-100 p-3">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{lesson.subject}</p>
                    <p className="text-xs text-gray-500">{lesson.student?.full_name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {formatDateTime(lesson.scheduled_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="success">Confirmed</Badge>
                    {lesson.video_room_url && (
                      <a
                        href={lesson.video_room_url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-primary text-xs py-1.5"
                      >
                        Start
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center py-6">
              No upcoming lessons.
            </p>
          )}
        </div>

        {/* Revenue summary */}
        <div className="card p-5">
          <h3 className="font-semibold text-gray-900 mb-4">This Month&apos;s Revenue</h3>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Gross earnings</span>
              <span className="font-medium">{formatCurrency(grossRevenue)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Platform fee (10%)</span>
              <span className="text-red-600">- {formatCurrency(grossRevenue - netRevenue)}</span>
            </div>
            <div className="border-t border-gray-100 pt-2 flex justify-between">
              <span className="font-semibold text-gray-900">Net earnings</span>
              <span className="font-bold text-green-700">{formatCurrency(netRevenue)}</span>
            </div>
          </div>
        </div>

        {/* Recent reviews */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900">Recent Reviews</h3>
            <div className="flex items-center gap-1 text-amber-500">
              <Star className="h-4 w-4 fill-amber-400" />
              <span className="text-sm font-semibold">
                {tutorProfile.average_rating.toFixed(1)}
              </span>
              <span className="text-xs text-gray-400">
                ({tutorProfile.total_reviews})
              </span>
            </div>
          </div>
          {reviews && reviews.length > 0 ? (
            <div className="space-y-3">
              {reviews.map((review) => (
                <div key={review.id} className="rounded-lg border border-gray-100 p-3">
                  <div className="flex items-center gap-1 mb-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3.5 w-3.5 ${
                          s <= review.rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-gray-200"
                        }`}
                      />
                    ))}
                    <span className="ml-1 text-xs text-gray-500">
                      by {(review.parent as { full_name?: string })?.full_name}
                    </span>
                  </div>
                  {review.comment && (
                    <p className="text-sm text-gray-700">{review.comment}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 text-center py-6">
              No reviews yet. Complete lessons to receive reviews!
            </p>
          )}
        </div>
      </div>

      {/* Chat shortcut */}
      <Link href="/tutor/chat" className="card p-4 flex items-center gap-3 hover:shadow-md transition-shadow">
        <div className="rounded-xl bg-brand-50 p-2.5">
          <MessageSquare className="h-5 w-5 text-brand-600" />
        </div>
        <div>
          <p className="font-medium text-gray-900">Messages</p>
          <p className="text-sm text-gray-500">Chat with your students</p>
        </div>
      </Link>
    </div>
  );
}
