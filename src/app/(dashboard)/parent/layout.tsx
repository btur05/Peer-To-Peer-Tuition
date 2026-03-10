import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Sidebar from "@/components/layout/Sidebar";
import TopBar from "@/components/layout/TopBar";
import { LayoutDashboard, CalendarPlus, Users, History, CreditCard } from "lucide-react";

const navItems = [
  { label: "Dashboard", href: "/parent", icon: LayoutDashboard },
  { label: "Book Lessons", href: "/parent/book", icon: CalendarPlus },
  { label: "My Children", href: "/parent/children", icon: Users },
  { label: "Lesson History", href: "/parent/history", icon: History },
  { label: "Billing", href: "/parent/billing", icon: CreditCard },
];

export default async function ParentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .single();

  if (!profile || profile.role !== "parent") redirect("/login");

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar
        navItems={navItems}
        role="parent"
        userName={profile.full_name}
        userAvatar={profile.avatar_url}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar title="Parent Dashboard" />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
