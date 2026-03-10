import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatDate } from "@/lib/utils";
import Badge from "@/components/ui/Badge";
import type { Resource } from "@/types";
import { FileText, ExternalLink, Download } from "lucide-react";

export default async function AdminResourcesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: resources } = await supabase
    .from("resources")
    .select("*, uploader:uploaded_by(full_name, role)")
    .order("created_at", { ascending: false });

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Resources Library</h2>
        <p className="text-gray-500 mt-1">
          All resources uploaded by tutors. {resources?.length ?? 0} total.
        </p>
      </div>

      {resources && resources.length > 0 ? (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Title</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Subject</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Type</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Uploaded By</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Visibility</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Date</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {resources.map((r: Resource & { uploader?: { full_name?: string } }) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-gray-400" />
                      <span className="font-medium text-gray-900">{r.title}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-700">{r.subject}</td>
                  <td className="px-4 py-3">
                    <Badge variant="default" className="capitalize">
                      {r.resource_type.replace("_", " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {r.uploader?.full_name ?? "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={r.is_public ? "success" : "default"}>
                      {r.is_public ? "Public" : "Private"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {formatDate(r.created_at)}
                  </td>
                  <td className="px-4 py-3">
                    {r.file_url && (
                      <a href={r.file_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                        <Download className="h-4 w-4" />
                      </a>
                    )}
                    {r.external_url && (
                      <a href={r.external_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card p-12 text-center text-gray-500">No resources yet.</div>
      )}
    </div>
  );
}
