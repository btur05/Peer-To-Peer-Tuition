import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { z } from "zod";
import type { TutorStatus } from "@/types";

const schema = z.object({
  status: z.enum(["approved", "rejected", "suspended", "pending"]),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  // Must be admin
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const { status } = parsed.data;
  const serviceClient = await createServiceClient();

  await serviceClient
    .from("tutor_profiles")
    .update({ status })
    .eq("user_id", id);

  const logAction =
    status === "approved"
      ? "tutor_approved"
      : status === "rejected"
      ? "tutor_rejected"
      : "profile_updated";

  await serviceClient.from("admin_logs").insert({
    action: logAction,
    actor_id: user.id,
    target_id: id,
    metadata: { new_status: status },
  });

  return NextResponse.json({ data: { success: true } });
  void (status as TutorStatus);
}
