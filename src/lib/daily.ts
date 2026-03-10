const DAILY_API_URL = "https://api.daily.co/v1";

export async function createDailyRoom(lessonId: string, scheduledAt: string) {
  const exp = Math.floor(new Date(scheduledAt).getTime() / 1000) + 3600 * 2; // 2 hours after start

  const res = await fetch(`${DAILY_API_URL}/rooms`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.DAILY_API_KEY}`,
    },
    body: JSON.stringify({
      name: `lesson-${lessonId}`,
      properties: {
        exp,
        enable_chat: true,
        enable_screenshare: true,
        max_participants: 10,
        lang: "en",
      },
    }),
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(`Daily.co room creation failed: ${error.info}`);
  }

  return res.json() as Promise<{ url: string; name: string; id: string }>;
}

export async function deleteDailyRoom(roomName: string) {
  const res = await fetch(`${DAILY_API_URL}/rooms/${roomName}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${process.env.DAILY_API_KEY}`,
    },
  });
  return res.ok;
}

export async function createMeetingToken(
  roomName: string,
  userId: string,
  isOwner: boolean
) {
  const res = await fetch(`${DAILY_API_URL}/meeting-tokens`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.DAILY_API_KEY}`,
    },
    body: JSON.stringify({
      properties: {
        room_name: roomName,
        user_id: userId,
        is_owner: isOwner,
        enable_recording: isOwner ? "cloud" : undefined,
      },
    }),
  });

  if (!res.ok) {
    throw new Error("Failed to create meeting token");
  }

  return res.json() as Promise<{ token: string }>;
}
