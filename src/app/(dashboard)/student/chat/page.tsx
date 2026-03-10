"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ChatRoom } from "@/types";
import RoomList from "@/components/chat/RoomList";
import ChatWindow from "@/components/chat/ChatWindow";
import { MessageSquare } from "lucide-react";

export default function StudentChatPage() {
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const supabase = createClient();

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);

      const { data } = await supabase
        .from("chat_rooms")
        .select(`
          *,
          tutor:tutor_id(full_name, avatar_url),
          last_message:chat_messages(content, created_at)
        `)
        .eq("student_id", user.id)
        .order("last_message_at", { ascending: false, nullsFirst: false });

      if (data) setRooms(data as ChatRoom[]);
    };
    load();
  }, [supabase]);

  if (!userId) return null;

  return (
    <div className="h-full -m-6 flex">
      {/* Room list */}
      <div className="w-72 flex-shrink-0 border-r border-gray-200 bg-white overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-4 py-3">
          <h2 className="font-semibold text-gray-900">Messages</h2>
        </div>
        <RoomList
          rooms={rooms}
          selectedRoomId={selectedRoom?.id ?? null}
          currentUserId={userId}
          isTutor={false}
          onSelect={setSelectedRoom}
        />
      </div>

      {/* Chat window */}
      <div className="flex-1 flex flex-col">
        {selectedRoom ? (
          <ChatWindow
            room={selectedRoom}
            currentUserId={userId}
            isTutor={false}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-gray-400 gap-3">
            <MessageSquare className="h-10 w-10" />
            <p className="text-sm">Select a conversation to start chatting</p>
          </div>
        )}
      </div>
    </div>
  );
}
