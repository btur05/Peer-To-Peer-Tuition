"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect, useState, useCallback } from "react";
import type { ChatMessage } from "@/types";

export function useChat(roomId: string, currentUserId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);

  const supabase = createClient();

  const loadMessages = useCallback(async () => {
    const { data } = await supabase
      .from("chat_messages")
      .select("*, sender:sender_id(full_name, avatar_url)")
      .eq("room_id", roomId)
      .order("created_at", { ascending: true });

    if (data) {
      setMessages(data as ChatMessage[]);
    }
    setLoading(false);
  }, [roomId, supabase]);

  useEffect(() => {
    loadMessages();

    const channel = supabase
      .channel(`chat:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as ChatMessage]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, loadMessages, supabase]);

  const sendMessage = async (content: string, type: ChatMessage["message_type"] = "text") => {
    await supabase.from("chat_messages").insert({
      room_id: roomId,
      sender_id: currentUserId,
      content,
      message_type: type,
    });
  };

  return { messages, loading, sendMessage };
}
