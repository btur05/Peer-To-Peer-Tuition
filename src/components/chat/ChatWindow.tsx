"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ChatMessage, ChatRoom } from "@/types";
import { formatTime } from "@/lib/utils";
import Avatar from "@/components/ui/Avatar";
import { Send, Paperclip, BookOpen } from "lucide-react";
import HomeworkModal from "@/components/chat/HomeworkModal";

interface ChatWindowProps {
  room: ChatRoom;
  currentUserId: string;
  isTutor: boolean;
}

export default function ChatWindow({ room, currentUserId, isTutor }: ChatWindowProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [showHomework, setShowHomework] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const supabase = createClient();

  const otherPerson = isTutor
    ? { name: (room.student as { full_name?: string })?.full_name ?? "Student", avatar: null }
    : { name: (room.tutor as { full_name?: string })?.full_name ?? "Tutor", avatar: null };

  const loadMessages = useCallback(async () => {
    const { data } = await supabase
      .from("chat_messages")
      .select("*, sender:sender_id(full_name, avatar_url)")
      .eq("room_id", room.id)
      .order("created_at", { ascending: true });

    if (data) setMessages(data as ChatMessage[]);

    // Mark messages as read
    await supabase
      .from("chat_messages")
      .update({ is_read: true })
      .eq("room_id", room.id)
      .neq("sender_id", currentUserId);
  }, [room.id, currentUserId, supabase]);

  useEffect(() => {
    loadMessages();

    const channel = supabase
      .channel(`room:${room.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${room.id}`,
        },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as ChatMessage]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [room.id, loadMessages, supabase]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sending) return;

    setSending(true);
    await supabase.from("chat_messages").insert({
      room_id: room.id,
      sender_id: currentUserId,
      content: input.trim(),
      message_type: "text",
    });

    setInput("");
    setSending(false);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-gray-100 p-4 bg-white">
        <Avatar name={otherPerson.name} src={otherPerson.avatar} size="sm" />
        <div>
          <p className="font-semibold text-gray-900 text-sm">{otherPerson.name}</p>
          <p className="text-xs text-gray-500 capitalize">
            {isTutor ? "Student" : "Tutor"}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-gray-50">
        {messages.map((msg) => {
          const isOwn = msg.sender_id === currentUserId;
          return (
            <div
              key={msg.id}
              className={`flex gap-2 ${isOwn ? "flex-row-reverse" : "flex-row"}`}
            >
              {!isOwn && (
                <Avatar
                  name={(msg.sender as { full_name?: string })?.full_name ?? "?"}
                  size="xs"
                  className="mt-1 flex-shrink-0"
                />
              )}
              <div className={`max-w-xs lg:max-w-md ${isOwn ? "items-end" : "items-start"} flex flex-col gap-0.5`}>
                {msg.message_type === "homework" ? (
                  <div
                    className={`rounded-2xl px-4 py-3 border-2 border-amber-200 bg-amber-50`}
                  >
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <BookOpen className="h-4 w-4 text-amber-600" />
                      <span className="text-xs font-semibold text-amber-700 uppercase tracking-wide">
                        Homework
                      </span>
                    </div>
                    <p className="text-sm text-gray-900">{msg.content}</p>
                    {msg.homework_due_date && (
                      <p className="text-xs text-amber-600 mt-1">
                        Due: {msg.homework_due_date}
                      </p>
                    )}
                  </div>
                ) : (
                  <div
                    className={`rounded-2xl px-4 py-2 ${
                      isOwn
                        ? "bg-brand-600 text-white rounded-tr-sm"
                        : "bg-white text-gray-900 border border-gray-200 rounded-tl-sm"
                    }`}
                  >
                    <p className="text-sm">{msg.content}</p>
                  </div>
                )}
                <span className="text-xs text-gray-400 px-1">
                  {formatTime(msg.created_at)}
                </span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form onSubmit={sendMessage} className="border-t border-gray-100 p-4 bg-white">
        <div className="flex items-center gap-2">
          {isTutor && (
            <button
              type="button"
              title="Send homework"
              onClick={() => setShowHomework(true)}
              className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-amber-600 transition-colors"
            >
              <BookOpen className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            title="Attach file"
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
          >
            <Paperclip className="h-5 w-5" />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="rounded-full bg-brand-600 p-2 text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>

      {showHomework && (
        <HomeworkModal
          roomId={room.id}
          studentId={room.student_id}
          tutorId={room.tutor_id}
          senderId={currentUserId}
          onClose={() => setShowHomework(false)}
        />
      )}
    </div>
  );
}
