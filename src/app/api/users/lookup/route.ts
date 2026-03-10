import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const email = request.nextUrl.searchParams.get("email");

  if (!email) {
    return NextResponse.json({ error: "Email required" }, { status: 400 });
  }

  const serviceClient = await createServiceClient();

  // Use admin auth API to find user by email
  const { data: { users }, error } = await serviceClient.auth.admin.listUsers();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const authUser = users.find((u) => u.email?.toLowerCase() === email.toLowerCase());

  if (!authUser) {
    return NextResponse.json({ data: null });
  }

  // Check they're a student
  const { data: profile } = await serviceClient
    .from("profiles")
    .select("user_id, full_name, role")
    .eq("user_id", authUser.id)
    .eq("role", "student")
    .single();

  if (!profile) {
    return NextResponse.json({ data: null });
  }

  return NextResponse.json({ data: profile });
}
