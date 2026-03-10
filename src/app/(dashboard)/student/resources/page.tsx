import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatDate } from "@/lib/utils";
import type { Resource } from "@/types";
import { FileText, Link as LinkIcon, Video, BookOpen, Download, ExternalLink } from "lucide-react";
import Badge from "@/components/ui/Badge";

const typeIcons: Record<Resource["resource_type"], React.ElementType> = {
  past_paper: FileText,
  worksheet: FileText,
  video: Video,
  link: LinkIcon,
  document: BookOpen,
};

const typeColors: Record<Resource["resource_type"], string> = {
  past_paper: "bg-purple-50 text-purple-600",
  worksheet: "bg-blue-50 text-blue-600",
  video: "bg-red-50 text-red-600",
  link: "bg-green-50 text-green-600",
  document: "bg-amber-50 text-amber-600",
};

const SUBJECTS = [
  "All", "Mathematics", "English", "Science", "History",
  "Physics", "Chemistry", "Biology", "French", "Spanish",
  "Geography", "Computer Science", "Economics",
];

export default async function StudentResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ subject?: string; type?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { subject, type } = await searchParams;

  let query = supabase
    .from("resources")
    .select("*, uploader:uploaded_by(full_name)")
    .eq("is_public", true)
    .order("created_at", { ascending: false });

  if (subject && subject !== "All") {
    query = query.eq("subject", subject);
  }
  if (type) {
    query = query.eq("resource_type", type);
  }

  const { data: resources } = await query;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Resource Library</h2>
        <p className="text-gray-500 mt-1">
          Past papers, worksheets, and study materials
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {SUBJECTS.map((s) => (
          <a
            key={s}
            href={s === "All" ? "/student/resources" : `/student/resources?subject=${encodeURIComponent(s)}`}
            className={`rounded-full px-4 py-1.5 text-sm font-medium border transition-colors ${
              (s === "All" && !subject) || subject === s
                ? "bg-brand-600 text-white border-brand-600"
                : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
            }`}
          >
            {s}
          </a>
        ))}
      </div>

      {/* Grid */}
      {resources && resources.length > 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {resources.map((resource: Resource & { uploader?: { full_name: string } }) => {
            const Icon = typeIcons[resource.resource_type];
            const colorClass = typeColors[resource.resource_type];
            return (
              <div key={resource.id} className="card p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between">
                  <div className={`rounded-xl p-2.5 ${colorClass}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <Badge variant="default" className="capitalize">
                    {resource.resource_type.replace("_", " ")}
                  </Badge>
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-900">{resource.title}</p>
                  {resource.description && (
                    <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                      {resource.description}
                    </p>
                  )}
                  <p className="text-xs text-gray-400 mt-2">
                    {resource.subject} &bull; {formatDate(resource.created_at)}
                    {resource.uploader && ` &bull; ${resource.uploader.full_name}`}
                  </p>
                </div>
                <div className="flex gap-2">
                  {resource.file_url && (
                    <a
                      href={resource.file_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary text-xs py-1.5 flex-1"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                  )}
                  {resource.external_url && (
                    <a
                      href={resource.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary text-xs py-1.5 flex-1"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open Link
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card p-12 text-center text-gray-500">
          No resources found. Check back later!
        </div>
      )}
    </div>
  );
}
