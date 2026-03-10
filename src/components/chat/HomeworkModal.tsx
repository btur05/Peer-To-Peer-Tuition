"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

interface HomeworkModalProps {
  roomId: string;
  studentId: string;
  tutorId: string;
  senderId: string;
  onClose: () => void;
}

export default function HomeworkModal({
  roomId,
  studentId,
  tutorId,
  senderId,
  onClose,
}: HomeworkModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supabase = createClient();

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !description || !dueDate) return;
    setLoading(true);
    setError(null);

    // Insert chat message with homework type
    const { error: msgError } = await supabase.from("chat_messages").insert({
      room_id: roomId,
      sender_id: senderId,
      content: `📚 ${title}\n\n${description}`,
      message_type: "homework",
      homework_due_date: dueDate,
    });

    if (msgError) {
      setError(msgError.message);
      setLoading(false);
      return;
    }

    // Insert homework record
    await supabase.from("homework").insert({
      tutor_id: tutorId,
      student_id: studentId,
      title,
      description,
      due_date: dueDate,
    });

    onClose();
  };

  return (
    <Modal open onClose={onClose} title="Send Homework">
      <form onSubmit={handleSend} className="space-y-4">
        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Algebra worksheet Chapter 4"
          required
        />
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Describe the homework task..."
            required
            className="input resize-none"
          />
        </div>
        <Input
          label="Due Date"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          min={new Date().toISOString().split("T")[0]}
          required
        />

        {error && (
          <p className="text-sm text-red-600">{error}</p>
        )}

        <div className="flex gap-3 justify-end pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={loading}>
            Send Homework
          </Button>
        </div>
      </form>
    </Modal>
  );
}
