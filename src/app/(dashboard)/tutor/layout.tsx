import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Sidebar from "@/components/layout/Sidebar";
import TopBar from "@/components/layout/TopBar";
import {
  LayoutDashboard,
  MessageSquare,
  Calendar,
  BookOpen,
  User,
  Clock,
  Video,
} from "lucide-react";

const navItems = [
  { label: "Dashboard", href: "/tutor", icon: LayoutDashboard },
  { label: "Bookings", href: "/tutor/bookings", icon: Calendar },
  { label: "Lessons", href: "/tutor/lessons", icon: Video },
  { label: "Chat", href: "/tutor/chat", icon: MessageSquare },
  { label: "Availability", href: "/tutor/availability", icon: Clock },
  { label: "Resources", href: "/tutor/resources", icon: BookOpen },
  { label: "My Profile", href: "/tutor/profile", icon: User },
];

export default async function TutorLayout({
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

  if (!profile || profile.role !== "tutor") redirect("/login");

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar
        navItems={navItems}
        role="tutor"
        userName={profile.full_name}
        userAvatar={profile.avatar_url}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar title="Tutor Portal" />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
