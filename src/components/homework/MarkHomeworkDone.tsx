"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Button from "@/components/ui/Button";
import { useRouter } from "next/navigation";

export default function MarkHomeworkDone({ homeworkId }: { homeworkId: string }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  const handleMark = async () => {
    setLoading(true);
    await supabase
      .from("homework")
      .update({ submitted: true, submitted_at: new Date().toISOString() })
      .eq("id", homeworkId);
    router.refresh();
    setLoading(false);
  };

  return (
    <Button size="sm" variant="secondary" loading={loading} onClick={handleMark}>
      Mark Done
    </Button>
  );
}
