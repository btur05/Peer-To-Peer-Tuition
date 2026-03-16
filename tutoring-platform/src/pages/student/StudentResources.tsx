import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Download, ExternalLink, FileText, Film, FolderOpen, Search } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select'
import type { Resource, ResourceType } from '../../types/database'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ResourceWithUploader = Resource & {
  uploader: { full_name: string } | null
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const RESOURCE_TYPE_LABELS: Record<ResourceType | 'all', string> = {
  all: 'All Types',
  past_paper: 'Past Paper',
  worksheet: 'Worksheet',
  video: 'Video',
  other: 'Other',
}

const RESOURCE_TYPES: (ResourceType | 'all')[] = [
  'all',
  'past_paper',
  'worksheet',
  'video',
  'other',
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function typeIcon(type: ResourceType) {
  switch (type) {
    case 'past_paper':
      return <FileText className="h-4 w-4" />
    case 'worksheet':
      return <BookOpen className="h-4 w-4" />
    case 'video':
      return <Film className="h-4 w-4" />
    default:
      return <FolderOpen className="h-4 w-4" />
  }
}

function typeBadgeClass(type: ResourceType): string {
  switch (type) {
    case 'past_paper':
      return 'bg-blue-100 text-blue-800 border-blue-200'
    case 'worksheet':
      return 'bg-green-100 text-green-800 border-green-200'
    case 'video':
      return 'bg-purple-100 text-purple-800 border-purple-200'
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200'
  }
}

// ---------------------------------------------------------------------------
// Skeleton cards
// ---------------------------------------------------------------------------

function ResourceSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="animate-pulse rounded-lg border bg-card p-5 shadow-sm">
          <div className="mb-3 h-4 w-3/4 rounded bg-muted" />
          <div className="mb-2 h-3 w-1/2 rounded bg-muted" />
          <div className="h-3 w-1/3 rounded bg-muted" />
          <div className="mt-4 h-8 w-full rounded bg-muted" />
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Resource Card
// ---------------------------------------------------------------------------

function ResourceCard({ resource }: { resource: ResourceWithUploader }) {
  const isVideo = resource.type === 'video'

  return (
    <Card className="flex flex-col justify-between transition-shadow hover:shadow-md">
      <CardHeader className="pb-2">
        <div className="mb-2 flex flex-wrap gap-2">
          {/* Subject badge */}
          <Badge variant="outline" className="capitalize">
            {resource.subject}
          </Badge>
          {/* Type badge */}
          <Badge
            className={cn(
              'flex items-center gap-1 border',
              typeBadgeClass(resource.type)
            )}
          >
            {typeIcon(resource.type)}
            {RESOURCE_TYPE_LABELS[resource.type]}
          </Badge>
        </div>
        <CardTitle className="line-clamp-2 text-base leading-snug">{resource.title}</CardTitle>
      </CardHeader>

      <CardContent className="pt-0">
        <p className="mb-4 text-xs text-muted-foreground">
          Uploaded by{' '}
          <span className="font-medium">{resource.uploader?.full_name ?? 'Unknown'}</span>
        </p>

        <Button
          variant="outline"
          size="sm"
          className="w-full gap-1.5"
          asChild
        >
          <a
            href={resource.file_url}
            target="_blank"
            rel="noopener noreferrer"
            download={!isVideo}
          >
            {isVideo ? (
              <>
                <ExternalLink className="h-3.5 w-3.5" />
                View Video
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                Download
              </>
            )}
          </a>
        </Button>
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function StudentResources() {
  const [resources, setResources] = useState<ResourceWithUploader[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState('')
  const [subjectFilter, setSubjectFilter] = useState<string>('all')
  const [typeFilter, setTypeFilter] = useState<ResourceType | 'all'>('all')

  // -------------------------------------------------------------------------
  // Fetch resources
  // -------------------------------------------------------------------------
  useEffect(() => {
    async function fetchResources() {
      setLoading(true)
      setError(null)

      const { data, error: fetchError } = await supabase
        .from('resources')
        .select(`
          *,
          uploader:profiles!resources_uploaded_by_fkey ( full_name )
        `)
        .order('created_at', { ascending: false })

      if (fetchError) {
        setError('Failed to load resources. Please try again.')
        setLoading(false)
        return
      }

      setResources((data ?? []) as ResourceWithUploader[])
      setLoading(false)
    }

    fetchResources()
  }, [])

  // -------------------------------------------------------------------------
  // Derived: unique subjects for the filter dropdown
  // -------------------------------------------------------------------------
  const subjects = useMemo(() => {
    const set = new Set(resources.map((r) => r.subject))
    return Array.from(set).sort()
  }, [resources])

  // -------------------------------------------------------------------------
  // Filtered resources
  // -------------------------------------------------------------------------
  const filteredResources = useMemo(() => {
    return resources.filter((r) => {
      if (subjectFilter !== 'all' && r.subject !== subjectFilter) return false
      if (typeFilter !== 'all' && r.type !== typeFilter) return false
      if (
        search.trim() &&
        !r.title.toLowerCase().includes(search.toLowerCase()) &&
        !r.subject.toLowerCase().includes(search.toLowerCase())
      ) {
        return false
      }
      return true
    })
  }, [resources, subjectFilter, typeFilter, search])

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {/* Page heading */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Resources</h1>
        <p className="mt-1 text-muted-foreground">
          Browse past papers, worksheets, videos, and more uploaded by your tutors.
        </p>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by title or subject…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Subject filter */}
        <Select value={subjectFilter} onValueChange={setSubjectFilter}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="All Subjects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Subjects</SelectItem>
            {subjects.map((subject) => (
              <SelectItem key={subject} value={subject}>
                {subject}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Type filter */}
        <Select
          value={typeFilter}
          onValueChange={(v) => setTypeFilter(v as ResourceType | 'all')}
        >
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            {RESOURCE_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {RESOURCE_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Results count */}
      {!loading && !error && (
        <p className="text-sm text-muted-foreground">
          {filteredResources.length === 0
            ? 'No resources found.'
            : `Showing ${filteredResources.length} resource${filteredResources.length === 1 ? '' : 's'}`}
          {(subjectFilter !== 'all' || typeFilter !== 'all' || search.trim()) && (
            <button
              onClick={() => {
                setSubjectFilter('all')
                setTypeFilter('all')
                setSearch('')
              }}
              className="ml-2 text-primary underline underline-offset-2 hover:no-underline"
            >
              Clear filters
            </button>
          )}
        </p>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <ResourceSkeleton />
      ) : filteredResources.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-20 text-center">
          <FolderOpen className="mb-4 h-12 w-12 text-muted-foreground/40" />
          <p className="font-medium text-muted-foreground">No resources found</p>
          <p className="mt-1 text-sm text-muted-foreground/60">
            {search || subjectFilter !== 'all' || typeFilter !== 'all'
              ? 'Try adjusting your filters or search term.'
              : 'Your tutors haven\'t uploaded any resources yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredResources.map((resource) => (
            <ResourceCard key={resource.id} resource={resource} />
          ))}
        </div>
      )}
    </div>
  )
}
