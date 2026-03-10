import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { createConnectAccount, createConnectAccountLink } from "@/lib/stripe";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (profile?.role !== "tutor") {
    return NextResponse.json({ error: "Only tutors can connect Stripe." }, { status: 403 });
  }

  const { data: tutorProfile } = await supabase
    .from("tutor_profiles")
    .select("stripe_account_id")
    .eq("user_id", user.id)
    .single();

  const serviceClient = await createServiceClient();

  let accountId = tutorProfile?.stripe_account_id;

  if (!accountId) {
    const { data: authUser } = await serviceClient.auth.admin.getUserById(user.id);
    const email = authUser.user?.email ?? "";
    const account = await createConnectAccount(email);
    accountId = account.id;

    await serviceClient
      .from("tutor_profiles")
      .update({ stripe_account_id: accountId })
      .eq("user_id", user.id);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const link = await createConnectAccountLink(accountId, appUrl);

  return NextResponse.json({ url: link.url });
}
