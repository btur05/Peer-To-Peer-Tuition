import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatDate } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import { ClipboardList, CheckCircle } from "lucide-react";
import MarkHomeworkDone from "@/components/homework/MarkHomeworkDone";

export default async function StudentHomeworkPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: homework } = await supabase
    .from("homework")
    .select("*, tutor:tutor_id(full_name)")
    .eq("student_id", user.id)
    .order("due_date", { ascending: true });

  const pending = homework?.filter((h) => !h.submitted) ?? [];
  const submitted = homework?.filter((h) => h.submitted) ?? [];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Homework</h2>
        <p className="text-gray-500 mt-1">
          {pending.length} task{pending.length !== 1 ? "s" : ""} to complete
        </p>
      </div>

      {/* Pending */}
      <section>
        <h3 className="font-semibold text-gray-900 mb-4">To Do</h3>
        {pending.length > 0 ? (
          <div className="space-y-3">
            {pending.map((hw) => {
              const isOverdue = new Date(hw.due_date) < new Date();
              return (
                <div key={hw.id} className="card p-4 flex items-start gap-4">
                  <div
                    className={`rounded-xl p-3 flex-shrink-0 ${
                      isOverdue ? "bg-red-50" : "bg-amber-50"
                    }`}
                  >
                    <ClipboardList
                      className={`h-5 w-5 ${isOverdue ? "text-red-600" : "text-amber-600"}`}
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-medium text-gray-900">{hw.title}</p>
                        <p className="text-sm text-gray-600 mt-1">{hw.description}</p>
                        <p className="text-xs text-gray-400 mt-1">
                          Set by {(hw.tutor as { full_name?: string })?.full_name}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2 flex-shrink-0">
                        <Badge variant={isOverdue ? "danger" : "warning"}>
                          {isOverdue ? "Overdue" : `Due ${formatDate(hw.due_date)}`}
                        </Badge>
                        <MarkHomeworkDone homeworkId={hw.id} />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card p-8 text-center">
            <CheckCircle className="h-10 w-10 text-green-500 mx-auto mb-3" />
            <p className="text-gray-500">All caught up! No pending homework.</p>
          </div>
        )}
      </section>

      {/* Submitted */}
      {submitted.length > 0 && (
        <section>
          <h3 className="font-semibold text-gray-900 mb-4">Completed</h3>
          <div className="space-y-3">
            {submitted.map((hw) => (
              <div key={hw.id} className="card p-4 flex items-center gap-4 opacity-70">
                <div className="rounded-xl bg-green-50 p-3 flex-shrink-0">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{hw.title}</p>
                  <p className="text-xs text-gray-400">
                    Submitted {hw.submitted_at ? formatDate(hw.submitted_at) : ""}
                  </p>
                </div>
                <Badge variant="success">Done</Badge>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
