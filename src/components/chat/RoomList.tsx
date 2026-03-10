"use client";

import { cn, timeAgo } from "@/lib/utils";
import type { ChatRoom } from "@/types";
import Avatar from "@/components/ui/Avatar";

interface RoomListProps {
  rooms: ChatRoom[];
  selectedRoomId: string | null;
  currentUserId: string;
  isTutor: boolean;
  onSelect: (room: ChatRoom) => void;
}

export default function RoomList({
  rooms,
  selectedRoomId,
  isTutor,
  onSelect,
}: RoomListProps) {
  if (rooms.length === 0) {
    return (
      <div className="p-4 text-center text-sm text-gray-500">
        No conversations yet.
      </div>
    );
  }

  return (
    <div className="divide-y divide-gray-100">
      {rooms.map((room) => {
        const other = isTutor
          ? (room.student as { full_name?: string; avatar_url?: string })
          : (room.tutor as { full_name?: string; avatar_url?: string });
        const name = other?.full_name ?? "Unknown";
        const lastMsg = room.last_message as { content?: string; created_at?: string } | null;

        return (
          <button
            key={room.id}
            onClick={() => onSelect(room)}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 transition-colors",
              selectedRoomId === room.id && "bg-brand-50"
            )}
          >
            <Avatar name={name} src={other?.avatar_url} size="md" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-900 truncate">{name}</p>
                {lastMsg?.created_at && (
                  <span className="text-xs text-gray-400 flex-shrink-0 ml-2">
                    {timeAgo(lastMsg.created_at)}
                  </span>
                )}
              </div>
              {lastMsg?.content && (
                <p className="text-xs text-gray-500 truncate">{lastMsg.content}</p>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
