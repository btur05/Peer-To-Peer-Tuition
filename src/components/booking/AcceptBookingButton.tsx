"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import { useRouter } from "next/navigation";

export default function AcceptBookingButton({ lessonId }: { lessonId: string }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleAccept = async () => {
    setLoading(true);
    await fetch(`/api/bookings/${lessonId}/confirm`, { method: "POST" });
    router.refresh();
    setLoading(false);
  };

  return (
    <Button size="sm" loading={loading} onClick={handleAccept}>
      Accept
    </Button>
  );
}
