import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Badge from "@/components/ui/Badge";
import { formatDate, formatCurrency } from "@/lib/utils";
import { Star } from "lucide-react";
import TutorActionButtons from "@/components/admin/TutorActionButtons";

export default async function AdminTutorsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { status = "all" } = await searchParams;

  let query = supabase
    .from("tutor_profiles")
    .select("*, profile:profile_id(full_name, avatar_url, created_at, phone)")
    .order("created_at", { ascending: false });

  if (status !== "all") {
    query = query.eq("status", status);
  }

  const { data: tutors } = await query;

  const statusFilters = [
    { value: "all", label: "All Tutors" },
    { value: "pending", label: "Pending Review" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" },
    { value: "suspended", label: "Suspended" },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Tutor Management</h2>
        <p className="text-gray-500 mt-1">Review applications and manage tutor accounts.</p>
      </div>

      {/* Status filters */}
      <div className="flex flex-wrap gap-2">
        {statusFilters.map((f) => (
          <a
            key={f.value}
            href={f.value === "all" ? "/admin/tutors" : `/admin/tutors?status=${f.value}`}
            className={`rounded-full px-4 py-1.5 text-sm font-medium border transition-colors ${
              status === f.value || (f.value === "all" && !status)
                ? "bg-brand-600 text-white border-brand-600"
                : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
            }`}
          >
            {f.label}
          </a>
        ))}
      </div>

      {/* Tutors table */}
      {tutors && tutors.length > 0 ? (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Tutor</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Subjects</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Rate</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Rating</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Status</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Joined</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tutors.map((tutor) => {
                const profile = tutor.profile as { full_name?: string; created_at?: string };
                return (
                  <tr key={tutor.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium text-gray-900">{profile?.full_name}</p>
                        {tutor.headline && (
                          <p className="text-xs text-gray-500 truncate max-w-48">
                            {tutor.headline}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 max-w-40">
                        {tutor.subjects.slice(0, 3).map((s: string) => (
                          <Badge key={s} variant="default" className="text-xs">
                            {s}
                          </Badge>
                        ))}
                        {tutor.subjects.length > 3 && (
                          <Badge variant="default" className="text-xs">
                            +{tutor.subjects.length - 3}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {formatCurrency(tutor.hourly_rate * 100)}/hr
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        <span>{tutor.average_rating.toFixed(1)}</span>
                        <span className="text-gray-400 text-xs">({tutor.total_reviews})</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          tutor.status === "approved"
                            ? "success"
                            : tutor.status === "pending"
                            ? "warning"
                            : tutor.status === "rejected"
                            ? "danger"
                            : "default"
                        }
                      >
                        {tutor.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">
                      {profile?.created_at ? formatDate(profile.created_at) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <TutorActionButtons
                        tutorUserId={tutor.user_id}
                        currentStatus={tutor.status}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card p-12 text-center text-gray-500">
          No tutors found.
        </div>
      )}
    </div>
  );
}
