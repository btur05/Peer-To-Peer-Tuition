import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Sidebar from "@/components/layout/Sidebar";
import TopBar from "@/components/layout/TopBar";
import {
  LayoutDashboard,
  MessageSquare,
  Calendar,
  BookOpen,
  ClipboardList,
} from "lucide-react";

const navItems = [
  { label: "Dashboard", href: "/student", icon: LayoutDashboard },
  { label: "Chat", href: "/student/chat", icon: MessageSquare },
  { label: "My Lessons", href: "/student/lessons", icon: Calendar },
  { label: "Homework", href: "/student/homework", icon: ClipboardList },
  { label: "Resources", href: "/student/resources", icon: BookOpen },
];

export default async function StudentLayout({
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

  if (!profile || profile.role !== "student") redirect("/login");

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar
        navItems={navItems}
        role="student"
        userName={profile.full_name}
        userAvatar={profile.avatar_url}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar title="Student Portal" />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
