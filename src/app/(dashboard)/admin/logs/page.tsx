import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatDateTime, timeAgo } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import type { LogAction } from "@/types";

const actionBadge = (action: LogAction) => {
  const map: Record<string, { label: string; variant: "success" | "warning" | "info" | "danger" | "default" }> = {
    lesson_booked: { label: "Lesson Booked", variant: "info" },
    lesson_cancelled: { label: "Cancelled", variant: "danger" },
    lesson_rescheduled: { label: "Rescheduled", variant: "warning" },
    lesson_completed: { label: "Completed", variant: "success" },
    tutor_applied: { label: "Tutor Applied", variant: "warning" },
    tutor_approved: { label: "Tutor Approved", variant: "success" },
    tutor_rejected: { label: "Tutor Rejected", variant: "danger" },
    payment_received: { label: "Payment", variant: "success" },
    payment_refunded: { label: "Refunded", variant: "warning" },
    review_posted: { label: "Review", variant: "info" },
    profile_updated: { label: "Profile Updated", variant: "default" },
  };
  const cfg = map[action] ?? { label: action, variant: "default" as const };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
};

export default async function AdminLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; page?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { action, page = "1" } = await searchParams;
  const pageNum = Math.max(1, parseInt(page));
  const pageSize = 50;
  const from = (pageNum - 1) * pageSize;

  let query = supabase
    .from("admin_logs")
    .select("*, actor:actor_id(full_name)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + pageSize - 1);

  if (action) {
    query = query.eq("action", action);
  }

  const { data: logs, count } = await query;

  const totalPages = Math.ceil((count ?? 0) / pageSize);

  const actionFilters = [
    "All", "lesson_booked", "lesson_cancelled", "lesson_completed",
    "tutor_applied", "tutor_approved", "payment_received",
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Activity Logs</h2>
        <p className="text-gray-500 mt-1">
          {count?.toLocaleString()} total events recorded.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {actionFilters.map((a) => (
          <a
            key={a}
            href={a === "All" ? "/admin/logs" : `/admin/logs?action=${a}`}
            className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
              (a === "All" && !action) || action === a
                ? "bg-brand-600 text-white border-brand-600"
                : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
            }`}
          >
            {a === "All" ? "All Events" : a.replace(/_/g, " ")}
          </a>
        ))}
      </div>

      {/* Logs table */}
      {logs && logs.length > 0 ? (
        <>
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Event</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Actor</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Details</th>
                  <th className="px-4 py-3 text-left font-medium text-gray-600">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      {actionBadge(log.action as LogAction)}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {(log.actor as { full_name?: string })?.full_name ?? "System"}
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs max-w-xs">
                      {Object.keys(log.metadata as Record<string, unknown>).length > 0
                        ? JSON.stringify(log.metadata).slice(0, 80)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">
                      <span title={formatDateTime(log.created_at)}>
                        {timeAgo(log.created_at)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">
                Page {pageNum} of {totalPages}
              </p>
              <div className="flex gap-2">
                {pageNum > 1 && (
                  <a
                    href={`/admin/logs?page=${pageNum - 1}${action ? `&action=${action}` : ""}`}
                    className="btn-secondary text-xs"
                  >
                    Previous
                  </a>
                )}
                {pageNum < totalPages && (
                  <a
                    href={`/admin/logs?page=${pageNum + 1}${action ? `&action=${action}` : ""}`}
                    className="btn-primary text-xs"
                  >
                    Next
                  </a>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="card p-12 text-center text-gray-500">No logs found.</div>
      )}
    </div>
  );
}
