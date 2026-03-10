"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import { useRouter } from "next/navigation";

export default function CompleteButton({ lessonId }: { lessonId: string }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleComplete = async () => {
    setLoading(true);
    await fetch(`/api/bookings/${lessonId}/complete`, { method: "POST" });
    router.refresh();
    setLoading(false);
  };

  return (
    <Button variant="secondary" size="sm" loading={loading} onClick={handleComplete}>
      Mark Complete
    </Button>
  );
}
