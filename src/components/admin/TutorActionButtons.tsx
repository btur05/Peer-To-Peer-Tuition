"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import { useRouter } from "next/navigation";
import type { TutorStatus } from "@/types";

interface Props {
  tutorUserId: string;
  currentStatus: TutorStatus;
}

export default function TutorActionButtons({ tutorUserId, currentStatus }: Props) {
  const [loading, setLoading] = useState<string | null>(null);
  const router = useRouter();

  const updateStatus = async (status: TutorStatus) => {
    setLoading(status);
    await fetch(`/api/tutors/${tutorUserId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    router.refresh();
    setLoading(null);
  };

  const deleteTutor = async () => {
    if (!confirm("Are you sure you want to permanently delete this tutor account?")) return;
    setLoading("delete");
    await fetch(`/api/tutors/${tutorUserId}`, { method: "DELETE" });
    router.refresh();
    setLoading(null);
  };

  return (
    <div className="flex gap-1.5 flex-wrap">
      {currentStatus === "pending" && (
        <>
          <Button
            size="sm"
            loading={loading === "approved"}
            onClick={() => updateStatus("approved")}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="danger"
            loading={loading === "rejected"}
            onClick={() => updateStatus("rejected")}
          >
            Reject
          </Button>
        </>
      )}
      {currentStatus === "approved" && (
        <Button
          size="sm"
          variant="secondary"
          loading={loading === "suspended"}
          onClick={() => updateStatus("suspended")}
        >
          Suspend
        </Button>
      )}
      {(currentStatus === "rejected" || currentStatus === "suspended") && (
        <Button
          size="sm"
          variant="secondary"
          loading={loading === "approved"}
          onClick={() => updateStatus("approved")}
        >
          Reinstate
        </Button>
      )}
      <Button
        size="sm"
        variant="danger"
        loading={loading === "delete"}
        onClick={deleteTutor}
      >
        Remove
      </Button>
    </div>
  );
}
