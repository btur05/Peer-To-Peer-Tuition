import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const serviceClient = await createServiceClient();

  // Soft delete: suspend and cancel future lessons
  await serviceClient
    .from("tutor_profiles")
    .update({ status: "suspended" })
    .eq("user_id", id);

  // Cancel all future pending/confirmed lessons
  await serviceClient
    .from("lessons")
    .update({
      status: "cancelled",
      cancellation_reason: "Tutor account removed by admin",
      cancelled_at: new Date().toISOString(),
    })
    .eq("tutor_id", id)
    .in("status", ["pending", "confirmed"])
    .gte("scheduled_at", new Date().toISOString());

  await serviceClient.from("admin_logs").insert({
    action: "tutor_rejected",
    actor_id: user.id,
    target_id: id,
    metadata: { action: "account_removed" },
  });

  return NextResponse.json({ data: { success: true } });
}
