import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Sidebar from "@/components/layout/Sidebar";
import TopBar from "@/components/layout/TopBar";
import { LayoutDashboard, Users, BarChart3, ScrollText, BookOpen } from "lucide-react";

const navItems = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Tutors", href: "/admin/tutors", icon: Users },
  { label: "Statistics", href: "/admin/stats", icon: BarChart3 },
  { label: "Activity Logs", href: "/admin/logs", icon: ScrollText },
  { label: "Resources", href: "/admin/resources", icon: BookOpen },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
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

  if (!profile || profile.role !== "admin") redirect("/login");

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar
        navItems={navItems}
        role="admin"
        userName={profile.full_name}
        userAvatar={profile.avatar_url}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar title="Admin Dashboard" />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
