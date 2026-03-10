"use client";

import { useEffect, useRef } from "react";

interface VideoRoomProps {
  roomUrl: string;
  token?: string;
  userName: string;
  onLeave?: () => void;
}

export default function VideoRoom({ roomUrl, token, userName, onLeave }: VideoRoomProps) {
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let callFrame: { destroy: () => void } | null = null;

    const init = async () => {
      // Dynamically import Daily.co to avoid SSR issues
      const DailyIframe = (await import("@daily-co/daily-js")).default;

      if (!frameRef.current) return;

      callFrame = DailyIframe.createFrame(frameRef.current, {
        showLeaveButton: true,
        showFullscreenButton: true,
        iframeStyle: {
          width: "100%",
          height: "100%",
          border: "none",
          borderRadius: "12px",
        },
      });

      callFrame.on("left-meeting", () => {
        onLeave?.();
      });

      const joinOptions: Record<string, string> = { url: roomUrl, userName };
      if (token) joinOptions.token = token;

      await callFrame.join(joinOptions);
    };

    init().catch(console.error);

    return () => {
      callFrame?.destroy();
    };
  }, [roomUrl, token, userName, onLeave]);

  return (
    <div
      ref={frameRef}
      className="w-full h-full min-h-[500px] rounded-xl overflow-hidden bg-gray-900"
    />
  );
}
