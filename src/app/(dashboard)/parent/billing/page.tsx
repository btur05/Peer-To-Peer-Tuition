import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import type { Payment } from "@/types";

export default async function ParentBillingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: payments } = await supabase
    .from("payments")
    .select(`
      *,
      lesson:lesson_id(subject, scheduled_at, tutor:tutor_id(full_name))
    `)
    .eq("payer_id", user.id)
    .order("created_at", { ascending: false });

  const totalPaid =
    payments
      ?.filter((p) => p.status === "paid")
      .reduce((s, p) => s + p.amount_pence, 0) ?? 0;

  const statusBadge = (status: Payment["status"]) => {
    const map: Record<Payment["status"], { label: string; variant: "success" | "warning" | "danger" | "default" }> = {
      paid: { label: "Paid", variant: "success" },
      pending: { label: "Pending", variant: "warning" },
      refunded: { label: "Refunded", variant: "info" as "default" },
      failed: { label: "Failed", variant: "danger" },
    };
    const { label, variant } = map[status];
    return <Badge variant={variant}>{label}</Badge>;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Billing</h2>
        <p className="text-gray-500 mt-1">Your payment history and receipts.</p>
      </div>

      <div className="card p-5 flex items-center gap-4">
        <div className="rounded-xl bg-green-50 p-3">
          <span className="text-2xl">💳</span>
        </div>
        <div>
          <p className="text-sm text-gray-600">Total Spent</p>
          <p className="text-3xl font-bold text-gray-900">{formatCurrency(totalPaid)}</p>
          <p className="text-xs text-gray-400">
            {payments?.filter((p) => p.status === "paid").length ?? 0} lessons paid
          </p>
        </div>
      </div>

      {payments && payments.length > 0 ? (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Lesson</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Date</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Amount</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {payments.map((payment) => {
                const lesson = payment.lesson as {
                  subject?: string;
                  scheduled_at?: string;
                  tutor?: { full_name?: string };
                } | null;
                return (
                  <tr key={payment.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{lesson?.subject ?? "—"}</p>
                      <p className="text-xs text-gray-500">{lesson?.tutor?.full_name}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {lesson?.scheduled_at
                        ? formatDateTime(lesson.scheduled_at)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {formatCurrency(payment.amount_pence)}
                    </td>
                    <td className="px-4 py-3">
                      {statusBadge(payment.status as Payment["status"])}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card p-12 text-center text-gray-500">No payments yet.</div>
      )}
    </div>
  );
}
