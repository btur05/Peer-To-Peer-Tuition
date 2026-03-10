"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Avatar from "@/components/ui/Avatar";
import { Users, UserPlus, Trash2 } from "lucide-react";

interface ChildLink {
  student_id: string;
  student: { full_name: string; avatar_url: string | null };
}

export default function ParentChildrenPage() {
  const [links, setLinks] = useState<ChildLink[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  const load = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("parent_student_links")
      .select("student_id, student:student_id(full_name, avatar_url)")
      .eq("parent_id", user.id);

    if (data) setLinks(data as ChildLink[]);
  };

  useEffect(() => {
    load();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    // Find student by email
    const { data: authUser } = await supabase
      .from("profiles")
      .select("user_id, full_name, role")
      .eq("role", "student")
      .ilike("user_id", email) // note: in production search by email via RPC
      .single();

    // In practice, search by email via a Supabase function.
    // For now we look up by profile email-based approach
    // We'll search auth users by email using an API route in production.
    // For the demo, use the /api/tutors lookup
    const res = await fetch(`/api/users/lookup?email=${encodeURIComponent(email)}`);
    const result = await res.json();

    if (!result.data) {
      setError("No student account found with that email address.");
      setLoading(false);
      return;
    }

    const studentId = result.data.user_id;

    const { error: linkError } = await supabase
      .from("parent_student_links")
      .insert({ parent_id: user.id, student_id: studentId });

    if (linkError) {
      setError(
        linkError.code === "23505"
          ? "This child is already linked to your account."
          : linkError.message
      );
      setLoading(false);
      return;
    }

    setShowModal(false);
    setEmail("");
    await load();
    setLoading(false);
    void authUser;
  };

  const handleUnlink = async (studentId: string) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    await supabase
      .from("parent_student_links")
      .delete()
      .eq("parent_id", user.id)
      .eq("student_id", studentId);

    await load();
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">My Children</h2>
          <p className="text-gray-500 mt-1">
            Link your children&apos;s student accounts to book lessons on their behalf.
          </p>
        </div>
        <Button onClick={() => setShowModal(true)}>
          <UserPlus className="h-4 w-4" />
          Link Child
        </Button>
      </div>

      {links.length > 0 ? (
        <div className="space-y-3">
          {links.map((link) => (
            <div
              key={link.student_id}
              className="card p-4 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <Avatar
                  name={link.student.full_name}
                  src={link.student.avatar_url}
                  size="md"
                />
                <div>
                  <p className="font-medium text-gray-900">{link.student.full_name}</p>
                  <p className="text-sm text-gray-500">Student</p>
                </div>
              </div>
              <button
                onClick={() => handleUnlink(link.student_id)}
                className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                title="Remove child"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="card p-12 text-center">
          <Users className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 mb-4">No children linked yet.</p>
          <Button onClick={() => setShowModal(true)}>
            <UserPlus className="h-4 w-4" />
            Link your first child
          </Button>
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Link a Child">
        <form onSubmit={handleLink} className="space-y-4">
          <p className="text-sm text-gray-600">
            Enter the email address of your child&apos;s student account.
          </p>
          <Input
            label="Child's email address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="child@example.com"
            required
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" type="button" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={loading}>
              Link Child
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
