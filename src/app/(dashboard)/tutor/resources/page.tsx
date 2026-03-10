"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Badge from "@/components/ui/Badge";
import type { Resource } from "@/types";
import { formatDate } from "@/lib/utils";
import { FileText, Plus, Trash2, ExternalLink } from "lucide-react";
import Modal from "@/components/ui/Modal";

const SUBJECTS = [
  "Mathematics", "English", "Science", "History", "Physics",
  "Chemistry", "Biology", "French", "Spanish", "Geography",
  "Computer Science", "Economics",
];

const TYPES: Resource["resource_type"][] = [
  "past_paper", "worksheet", "video", "link", "document",
];

export default function TutorResourcesPage() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    subject: SUBJECTS[0],
    resource_type: TYPES[0] as Resource["resource_type"],
    external_url: "",
    is_public: true,
  });

  const supabase = createClient();

  const load = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const { data } = await supabase
      .from("resources")
      .select("*")
      .eq("uploaded_by", user.id)
      .order("created_at", { ascending: false });

    if (data) setResources(data as Resource[]);
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setLoading(true);

    await supabase.from("resources").insert({
      uploaded_by: userId,
      ...form,
      file_url: null,
    });

    await load();
    setShowModal(false);
    setForm({ title: "", description: "", subject: SUBJECTS[0], resource_type: TYPES[0], external_url: "", is_public: true });
    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    await supabase.from("resources").delete().eq("id", id);
    await load();
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Resources</h2>
          <p className="text-gray-500 mt-1">Share materials with your students.</p>
        </div>
        <Button onClick={() => setShowModal(true)}>
          <Plus className="h-4 w-4" />
          Add Resource
        </Button>
      </div>

      {resources.length > 0 ? (
        <div className="space-y-3">
          {resources.map((r) => (
            <div key={r.id} className="card p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-blue-50 p-2.5">
                  <FileText className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="font-medium text-gray-900">{r.title}</p>
                  <p className="text-xs text-gray-500">
                    {r.subject} &bull; {r.resource_type.replace("_", " ")} &bull;{" "}
                    {formatDate(r.created_at)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={r.is_public ? "success" : "default"}>
                  {r.is_public ? "Public" : "Private"}
                </Badge>
                {r.external_url && (
                  <a
                    href={r.external_url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1.5 text-gray-400 hover:text-brand-600 transition-colors"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
                <button
                  onClick={() => handleDelete(r.id)}
                  className="p-1.5 text-gray-400 hover:text-red-600 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card p-12 text-center text-gray-500">
          No resources yet. Add your first one!
        </div>
      )}

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Add Resource">
        <form onSubmit={handleAdd} className="space-y-4">
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            required
          />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={2}
              className="input resize-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Subject</label>
              <select
                value={form.subject}
                onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                className="input"
              >
                {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Type</label>
              <select
                value={form.resource_type}
                onChange={(e) => setForm((f) => ({ ...f, resource_type: e.target.value as Resource["resource_type"] }))}
                className="input"
              >
                {TYPES.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
              </select>
            </div>
          </div>
          <Input
            label="External URL (optional)"
            type="url"
            value={form.external_url}
            onChange={(e) => setForm((f) => ({ ...f, external_url: e.target.value }))}
            placeholder="https://"
          />
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_public}
              onChange={(e) => setForm((f) => ({ ...f, is_public: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300 text-brand-600"
            />
            <span className="text-sm text-gray-700">Make publicly visible to all students</span>
          </label>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" type="button" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" loading={loading}>Add Resource</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
