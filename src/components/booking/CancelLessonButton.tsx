"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { useRouter } from "next/navigation";

export default function CancelLessonButton({ lessonId }: { lessonId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleCancel = async () => {
    setLoading(true);
    setError(null);

    const res = await fetch(`/api/bookings/${lessonId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });

    const result = await res.json();
    if (!res.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }

    setOpen(false);
    router.refresh();
    setLoading(false);
  };

  return (
    <>
      <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
        Cancel
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Cancel Lesson">
        <div className="space-y-4">
          <p className="text-sm text-gray-600">
            Are you sure you want to cancel this lesson? This action cannot be undone and
            may result in a cancellation fee.
          </p>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">
              Reason (optional)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Let the tutor know why you're cancelling..."
              className="input resize-none"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Keep Lesson
            </Button>
            <Button variant="danger" loading={loading} onClick={handleCancel}>
              Cancel Lesson
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
