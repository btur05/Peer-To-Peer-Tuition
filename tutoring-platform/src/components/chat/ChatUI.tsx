import { useCallback, useEffect, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import {
  MessageSquare,
  Send,
  Paperclip,
  Users,
  UserPlus,
  ShieldAlert,
  Pencil,
  Check,
  X,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Badge } from '../ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../ui/dialog'
import { Label } from '../ui/label'
import type { Profile, UserRole } from '../../types/database'
import type { RealtimeChannel } from '@supabase/supabase-js'

// ─────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────

interface ConversationMemberWithProfile {
  user_id: string
  profile: Profile
}

interface ConversationWithMeta {
  id: string
  type: 'direct' | 'group'
  name: string | null
  created_by: string
  created_at: string
  members: ConversationMemberWithProfile[]
  lastMessage: string | null
  lastMessageAt: string | null
  displayName: string
  displayAvatarUrl: string | null
}

interface ChatMessageWithSender {
  id: string
  conversation_id: string
  sender_id: string
  content: string
  type: 'text' | 'file'
  file_url: string | null
  created_at: string
  edited_at?: string | null
  sender: Profile
}

// Pending attachment (queued before sending)
interface PendingFile {
  id: string
  file: File
  previewUrl: string | null  // object URL for images, null for other files
}

// For the group-chat creation dialog (tutor)
interface BookingOption {
  bookingId: string
  tutorId: string
  studentId: string
  studentName: string
  parentId: string | null
  parentName: string | null
  slotTime: string
}

// For the DM creation dialog (admin / tutor / parent)
interface UserOption {
  userId: string
  userName: string
  userAvatarUrl: string | null
  userRole: string
  bookedBefore?: boolean
}

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function isImageContent(fileUrl: string | null, fileName: string): boolean {
  if (!fileUrl) return false
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext)
}

// ─────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────

function ConversationItem({
  conv,
  selected,
  onClick,
}: {
  conv: ConversationWithMeta
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors hover:bg-accent',
        selected && 'bg-accent'
      )}
    >
      <Avatar className="h-10 w-10 shrink-0">
        <AvatarImage src={conv.displayAvatarUrl ?? undefined} />
        <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
          {conv.type === 'group' ? <Users className="h-4 w-4" /> : getInitials(conv.displayName)}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <p className="truncate text-sm font-medium">{conv.displayName}</p>
          {conv.type === 'group' && (
            <Badge variant="secondary" className="text-[10px] shrink-0">Group</Badge>
          )}
        </div>
        {conv.lastMessage ? (
          <p className="truncate text-xs text-muted-foreground">{conv.lastMessage}</p>
        ) : (
          <p className="truncate text-xs text-muted-foreground italic">No messages yet</p>
        )}
      </div>
    </button>
  )
}

function MessageBubble({
  message,
  isMine,
  isGroupChat,
  isEditing,
  editDraft,
  onEditStart,
  onEditChange,
  onEditSave,
  onEditCancel,
  onImageClick,
}: {
  message: ChatMessageWithSender
  isMine: boolean
  isGroupChat: boolean
  isEditing: boolean
  editDraft: string
  onEditStart: () => void
  onEditChange: (v: string) => void
  onEditSave: () => void
  onEditCancel: () => void
  onImageClick: (url: string) => void
}) {
  const isFile = message.type === 'file'
  const isImage = isFile && isImageContent(message.file_url, message.content)
  const isOptimistic = message.id.startsWith('opt-')

  const timeRow = (
    <p className="text-[10px] text-muted-foreground mt-0.5 px-0.5">
      {format(parseISO(message.created_at), 'h:mm a')}
      {message.edited_at && <span className="ml-1 opacity-60">· edited</span>}
    </p>
  )

  // ── Image message ─────────────────────────────────────────
  if (isImage && message.file_url) {
    return (
      <div className={cn('flex flex-col gap-0', isMine ? 'items-end' : 'items-start')}>
        {isGroupChat && !isMine && (
          <p className="text-xs font-semibold text-primary mb-1 px-0.5">
            {message.sender?.full_name ?? '?'}
          </p>
        )}
        <button
          onClick={() => onImageClick(message.file_url!)}
          className="rounded-2xl overflow-hidden shadow-sm hover:opacity-95 active:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ maxWidth: 'min(320px, 68vw)' }}
        >
          <img
            src={message.file_url}
            alt="Image"
            className="block w-full h-full object-contain"
            style={{ maxWidth: 'min(320px, 68vw)', maxHeight: 320 }}
            loading="lazy"
          />
        </button>
        {timeRow}
      </div>
    )
  }

  // ── Text / file message ───────────────────────────────────
  return (
    <div className={cn('flex flex-col gap-0', isMine ? 'items-end' : 'items-start')}>
      {isGroupChat && !isMine && (
        <p className="text-xs font-semibold text-primary mb-1 px-0.5">
          {message.sender?.full_name ?? '?'}
        </p>
      )}

      {/* Wrapper gives hover surface for the edit button */}
      <div className="group relative">
        {/* Edit pencil — sits just outside the left edge of the bubble, my messages only */}
        {isMine && !isFile && !isOptimistic && !isEditing && (
          <button
            onClick={onEditStart}
            title="Edit message"
            className="absolute -left-6 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-opacity"
          >
            <Pencil className="h-3 w-3" />
          </button>
        )}

        <div
          className={cn(
            'rounded-2xl text-sm shadow-sm px-3.5 py-2',
            'max-w-[min(400px,68vw)]',
            isMine
              ? 'rounded-br-none bg-primary text-primary-foreground'
              : 'rounded-bl-none bg-muted text-foreground',
          )}
        >
          {isEditing ? (
            <div className="min-w-[160px] space-y-2">
              <textarea
                autoFocus
                rows={1}
                value={editDraft}
                onChange={(e) => {
                  onEditChange(e.target.value)
                  e.target.style.height = 'auto'
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onEditSave() }
                  if (e.key === 'Escape') onEditCancel()
                }}
                className="w-full resize-none bg-transparent outline-none text-sm leading-relaxed"
              />
              <div className="flex items-center justify-end gap-3 pt-1 border-t border-current/20 text-xs">
                <button onClick={onEditCancel} className="opacity-70 hover:opacity-100">Cancel</button>
                <button onClick={onEditSave} className="font-semibold hover:opacity-80">Save</button>
              </div>
            </div>
          ) : isFile && message.file_url ? (
            <a
              href={message.file_url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                'flex items-center gap-2',
                isMine ? 'text-primary-foreground' : 'text-primary'
              )}
            >
              <Paperclip className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate max-w-[240px] underline underline-offset-2">
                {message.content || 'File'}
              </span>
            </a>
          ) : (
            <p className="whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
          )}
        </div>
      </div>

      {timeRow}
    </div>
  )
}

// ─────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────

export default function ChatUI({ role, tutorPendingApproval = false, initialDmTargetId }: { role: UserRole; tutorPendingApproval?: boolean; initialDmTargetId?: string }) {
  const { profile } = useAuthStore()
  const { toast } = useToast()

  const [conversations, setConversations] = useState<ConversationWithMeta[]>([])
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessageWithSender[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [loadingConvs, setLoadingConvs] = useState(true)
  const [loadingMsgs, setLoadingMsgs] = useState(false)
  const [sendingFile, setSendingFile] = useState(false)

  // New Group Chat dialog (tutor)
  const [groupDialogOpen, setGroupDialogOpen] = useState(false)
  const [bookingOptions, setBookingOptions] = useState<BookingOption[]>([])
  const [selectedBookingOption, setSelectedBookingOption] = useState<string | null>(null)
  const [groupName, setGroupName] = useState('')
  const [creatingGroup, setCreatingGroup] = useState(false)

  // New DM dialog (parent / student)
  const [dmDialogOpen, setDmDialogOpen] = useState(false)
  const [userOptions, setUserOptions] = useState<UserOption[]>([])
  const [dmSearchQuery, setDmSearchQuery] = useState('')
  const [creatingDm, setCreatingDm] = useState(false)

  // Message editing
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')

  // Pending attachments (queued before send)
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([])

  // Image lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const channelRef = useRef<RealtimeChannel | null>(null)
  const globalChannelRef = useRef<RealtimeChannel | null>(null)
  // Keep a ref to pending files so the unmount cleanup isn't stale
  const pendingFilesRef = useRef<PendingFile[]>([])
  pendingFilesRef.current = pendingFiles

  // Revoke all object URLs on unmount
  useEffect(() => {
    return () => { pendingFilesRef.current.forEach((p) => { if (p.previewUrl) URL.revokeObjectURL(p.previewUrl) }) }
  }, [])

  // Global ESC handler for lightbox
  useEffect(() => {
    if (!lightboxUrl) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setLightboxUrl(null) }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [lightboxUrl])
  // Version counter — prevents a slow mount-load from overwriting a newer load
  const loadVersionRef = useRef(0)

  const selectedConv = conversations.find((c) => c.id === selectedConvId) ?? null

  // ── Scroll to bottom on new messages ──────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── Load conversations ─────────────────────────────────────
  const loadConversations = useCallback(async () => {
    if (!profile?.id) return
    loadVersionRef.current += 1
    const myVersion = loadVersionRef.current
    setLoadingConvs(true)

    // Fetch conversation IDs the user is a member of, plus conversation details + all members
    const { data: memberRows, error } = await supabase
      .from('conversation_members')
      .select(`
        conversation_id,
        conversation:conversations (
          id, type, name, created_by, created_at,
          members:conversation_members (
            user_id,
            profile:profiles ( id, full_name, avatar_url, role, email, username, created_at )
          )
        )
      `)
      .eq('user_id', profile.id)

    if (error || !memberRows) {
      setLoadingConvs(false)
      return
    }

    const convIds = memberRows.map((r) => r.conversation_id)

    // Fetch last message for each conversation
    const { data: lastMsgs } = convIds.length
      ? await supabase
          .from('conversation_messages')
          .select('conversation_id, content, type, created_at')
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false })
      : { data: [] }

    const lastMsgMap: Record<string, { content: string; created_at: string }> = {}
    if (lastMsgs) {
      for (const msg of lastMsgs) {
        if (!lastMsgMap[msg.conversation_id]) {
          lastMsgMap[msg.conversation_id] = {
            content: msg.type === 'file' ? '📎 File attachment' : msg.content,
            created_at: msg.created_at,
          }
        }
      }
    }

    const result: ConversationWithMeta[] = memberRows
      .filter((r) => r.conversation)
      .map((r) => {
        const conv = r.conversation as {
          id: string
          type: 'direct' | 'group'
          name: string | null
          created_by: string
          created_at: string
          members: Array<{ user_id: string; profile: Profile }>
        }
        const members = conv.members ?? []
        const otherMembers = members.filter((m) => m.user_id !== profile!.id)
        const lastMsg = lastMsgMap[conv.id]

        let displayName = conv.name ?? ''
        let displayAvatarUrl: string | null = null

        if (conv.type === 'direct') {
          const other = otherMembers[0]
          displayName = other?.profile?.full_name ?? 'Unknown'
          displayAvatarUrl = other?.profile?.avatar_url ?? null
        } else {
          displayName = conv.name || otherMembers.map((m) => m.profile?.full_name ?? '?').join(', ')
        }

        return {
          id: conv.id,
          type: conv.type,
          name: conv.name,
          created_by: conv.created_by,
          created_at: conv.created_at,
          members,
          lastMessage: lastMsg?.content ?? null,
          lastMessageAt: lastMsg?.created_at ?? null,
          displayName,
          displayAvatarUrl,
        }
      })
      // Sort by last message time (most recent first), then created_at
      .sort((a, b) => {
        const ta = a.lastMessageAt ?? a.created_at
        const tb = b.lastMessageAt ?? b.created_at
        return tb.localeCompare(ta)
      })

    // Discard if a newer load has started (prevents race overwriting fresh data)
    if (myVersion !== loadVersionRef.current) return
    setConversations(result)
    setLoadingConvs(false)
  }, [profile?.id])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  // ── Find or create a DM conversation ─────────────────────
  // Defined before the useEffect that depends on it (const is not hoisted).
  const findOrCreateDm = useCallback(async (targetUserId: string) => {
    if (!profile?.id) return
    setCreatingDm(true)

    // Check if DM already exists between these two users
    const { data: myMemberships } = await supabase
      .from('conversation_members')
      .select('conversation_id')
      .eq('user_id', profile.id)

    const myConvIds = (myMemberships ?? []).map((m) => m.conversation_id)

    if (myConvIds.length > 0) {
      const { data: sharedConvs } = await supabase
        .from('conversation_members')
        .select('conversation_id, conversation:conversations ( type )')
        .eq('user_id', targetUserId)
        .in('conversation_id', myConvIds)

      const existingDm = (sharedConvs ?? []).find(
        (m) => (m.conversation as { type: string })?.type === 'direct'
      )

      if (existingDm) {
        setDmDialogOpen(false)
        setCreatingDm(false)
        await loadConversations()
        setSelectedConvId(existingDm.conversation_id)
        return
      }
    }

    // Use a server-side RPC to create conversation + both members in one transaction,
    // bypassing the circular RLS dependency on conv_members_insert.
    const newConvId = crypto.randomUUID()
    const { error } = await supabase.rpc('create_dm_conversation', {
      p_conv_id: newConvId,
      p_other_id: targetUserId,
    })

    if (error) {
      toast({ title: 'Error', description: 'Failed to start conversation.', variant: 'destructive' })
      setCreatingDm(false)
      return
    }

    setDmDialogOpen(false)
    setCreatingDm(false)
    await loadConversations()
    setSelectedConvId(newConvId)
  }, [profile?.id, toast, loadConversations])

  // ── Auto-open DM when navigated here with a target tutor ──
  const initialDmHandled = useRef(false)
  useEffect(() => {
    if (!initialDmTargetId || !profile?.id || initialDmHandled.current) return
    initialDmHandled.current = true
    findOrCreateDm(initialDmTargetId)
  }, [initialDmTargetId, profile?.id, findOrCreateDm])

  // ── Global realtime: update last message previews ──────────
  useEffect(() => {
    if (!profile?.id) return

    const chan = supabase
      .channel('chat-global-updates')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'conversation_messages' },
        (payload) => {
          const msg = payload.new as { conversation_id: string; content: string; type: string; created_at: string }
          setConversations((prev) =>
            prev.map((c) =>
              c.id === msg.conversation_id
                ? {
                    ...c,
                    lastMessage: msg.type === 'file' ? '📎 File attachment' : msg.content,
                    lastMessageAt: msg.created_at,
                  }
                : c
            )
          )
        }
      )
      .subscribe()

    globalChannelRef.current = chan
    return () => { supabase.removeChannel(chan) }
  }, [profile?.id])

  // ── Load messages + realtime for selected conversation ────
  const fetchMessages = useCallback(async (convId: string) => {
    setLoadingMsgs(true)
    const { data, error } = await supabase
      .from('conversation_messages')
      .select('*, sender:profiles!conversation_messages_sender_id_fkey ( id, full_name, avatar_url, role, email, username, created_at )')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true })

    if (!error && data) {
      setMessages(data as ChatMessageWithSender[])
    }
    setLoadingMsgs(false)
  }, [])

  useEffect(() => {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current)
      channelRef.current = null
    }
    setEditingMsgId(null)
    if (!selectedConvId) {
      setMessages([])
      return
    }

    fetchMessages(selectedConvId)

    const chan = supabase
      .channel(`conv-thread-${selectedConvId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'conversation_messages',
          filter: `conversation_id=eq.${selectedConvId}`,
        },
        async (payload) => {
          const { data } = await supabase
            .from('conversation_messages')
            .select('*, sender:profiles!conversation_messages_sender_id_fkey ( id, full_name, avatar_url, role, email, username, created_at )')
            .eq('id', payload.new.id)
            .single()

          if (data) {
            setMessages((prev) => {
              const withoutOptimistic = prev.filter(
                (m) => !(
                  m.id.startsWith('opt-') &&
                  m.sender_id === data.sender_id &&
                  m.content === data.content &&
                  m.conversation_id === data.conversation_id
                )
              )
              if (withoutOptimistic.some((m) => m.id === data.id)) return withoutOptimistic
              return [...withoutOptimistic, data as ChatMessageWithSender]
            })
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'conversation_messages',
          filter: `conversation_id=eq.${selectedConvId}`,
        },
        (payload) => {
          const updated = payload.new as ChatMessageWithSender
          setMessages((prev) =>
            prev.map((m) =>
              m.id === updated.id
                ? { ...m, content: updated.content, edited_at: updated.edited_at }
                : m
            )
          )
        }
      )
      .subscribe()

    channelRef.current = chan
    return () => { supabase.removeChannel(chan) }
  }, [selectedConvId, fetchMessages])

  // ── Pending attachment helpers ─────────────────────────────
  function addPendingFile(file: File) {
    if (pendingFilesRef.current.length >= 10) {
      toast({ title: 'Maximum 10 attachments per message', variant: 'destructive' })
      return
    }
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    setPendingFiles((prev) => [
      ...prev,
      { id: `pf-${Date.now()}-${Math.random()}`, file, previewUrl },
    ])
  }

  function removePendingFile(id: string) {
    setPendingFiles((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((p) => p.id !== id)
    })
  }

  // ── Upload one file, return its public URL or null ─────────
  async function uploadFile(file: File): Promise<string | null> {
    if (!selectedConvId || !profile?.id) return null
    const name = file.name || `file-${Date.now()}`
    const filePath = `${selectedConvId}/${profile.id}/${Date.now()}_${name}`
    const { data, error } = await supabase.storage
      .from('chat-files')
      .upload(filePath, file, { upsert: false })
    if (error || !data) {
      toast({ title: 'Upload failed', description: error?.message, variant: 'destructive' })
      return null
    }
    return supabase.storage.from('chat-files').getPublicUrl(data.path).data.publicUrl
  }

  // ── Send (text, files, or both) ────────────────────────────
  async function sendMessage() {
    const caption = newMessage.trim()
    const hasFiles = pendingFiles.length > 0
    if (!caption && !hasFiles) return
    if (!selectedConvId || !profile?.id) return

    // Clear input immediately
    setNewMessage('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    const filesToSend = [...pendingFiles]
    filesToSend.forEach((p) => { if (p.previewUrl) URL.revokeObjectURL(p.previewUrl) })
    setPendingFiles([])

    if (!hasFiles) {
      // Pure text — optimistic
      const optimistic: ChatMessageWithSender = {
        id: `opt-${Date.now()}`,
        conversation_id: selectedConvId,
        sender_id: profile.id,
        content: caption,
        type: 'text',
        file_url: null,
        created_at: new Date().toISOString(),
        sender: profile as Profile,
      }
      setMessages((prev) => [...prev, optimistic])
      const { error } = await supabase.from('conversation_messages').insert({
        conversation_id: selectedConvId,
        sender_id: profile.id,
        content: caption,
        type: 'text',
      })
      if (error) {
        setMessages((prev) => prev.filter((m) => m.id !== optimistic.id))
        toast({ title: 'Error', description: 'Failed to send message.', variant: 'destructive' })
      }
      return
    }

    // Has files — upload each then send caption
    setSendingFile(true)
    for (const pf of filesToSend) {
      const url = await uploadFile(pf.file)
      if (!url) continue
      await supabase.from('conversation_messages').insert({
        conversation_id: selectedConvId,
        sender_id: profile.id,
        content: pf.file.name || 'file',
        type: 'file',
        file_url: url,
      })
    }
    if (caption) {
      const optimistic: ChatMessageWithSender = {
        id: `opt-${Date.now()}`,
        conversation_id: selectedConvId,
        sender_id: profile.id,
        content: caption,
        type: 'text',
        file_url: null,
        created_at: new Date().toISOString(),
        sender: profile as Profile,
      }
      setMessages((prev) => [...prev, optimistic])
      const { error } = await supabase.from('conversation_messages').insert({
        conversation_id: selectedConvId,
        sender_id: profile.id,
        content: caption,
        type: 'text',
      })
      if (error) setMessages((prev) => prev.filter((m) => m.id !== optimistic.id))
    }
    setSendingFile(false)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
    // Shift+Enter → newline (default)
  }

  // ── Edit message ───────────────────────────────────────────
  async function saveEdit() {
    if (!editingMsgId || !profile?.id) return
    const content = editDraft.trim()
    if (!content) return
    const now = new Date().toISOString()
    setMessages((prev) =>
      prev.map((m) => m.id === editingMsgId ? { ...m, content, edited_at: now } : m)
    )
    setEditingMsgId(null)
    const { error } = await supabase
      .from('conversation_messages')
      .update({ content, edited_at: now })
      .eq('id', editingMsgId)
      .eq('sender_id', profile.id)
    if (error) toast({ title: 'Error', description: 'Failed to save edit.', variant: 'destructive' })
  }

  // ── File picker / paste → add to queue ────────────────────
  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    Array.from(e.target.files ?? []).forEach(addPendingFile)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const imageItem = Array.from(e.clipboardData.items).find((item) =>
      item.type.startsWith('image/')
    )
    if (!imageItem) return
    e.preventDefault()
    const file = imageItem.getAsFile()
    if (file) addPendingFile(file)
  }

  // ── Create group chat (tutor only) ────────────────────────
  async function openGroupDialog() {
    if (!profile?.id) return
    // Load tutor's confirmed/completed bookings with student + parent info
    const { data } = await supabase
      .from('bookings')
      .select(`
        id,
        tutor_id,
        student_id,
        booked_by_parent_id,
        student:profiles!bookings_student_id_fkey ( full_name ),
        parent:profiles!bookings_booked_by_parent_id_fkey ( full_name ),
        slot:availability_slots ( start_time )
      `)
      .eq('tutor_id', profile.id)
      .in('status', ['confirmed', 'completed'])
      .order('created_at', { ascending: false })

    const opts: BookingOption[] = (data ?? []).map((b: {
      id: string
      tutor_id: string
      student_id: string
      booked_by_parent_id: string | null
      student: { full_name: string } | null
      parent: { full_name: string } | null
      slot: { start_time: string } | null
    }) => ({
      bookingId: b.id,
      tutorId: b.tutor_id,
      studentId: b.student_id,
      studentName: b.student?.full_name ?? 'Student',
      parentId: b.booked_by_parent_id,
      parentName: b.parent?.full_name ?? null,
      slotTime: b.slot?.start_time ?? '',
    }))

    setBookingOptions(opts)
    setSelectedBookingOption(opts[0]?.bookingId ?? null)
    setGroupName('')
    setGroupDialogOpen(true)
  }

  async function createGroupChat() {
    if (!profile?.id || !selectedBookingOption) return
    const opt = bookingOptions.find((o) => o.bookingId === selectedBookingOption)
    if (!opt) return
    setCreatingGroup(true)

    const name = groupName.trim() || `${opt.studentName}'s Lessons`

    const newConvId = crypto.randomUUID()
    const memberIds = [
      opt.tutorId,
      opt.studentId,
      ...(opt.parentId ? [opt.parentId] : []),
    ]
    const { error: convErr } = await supabase.rpc('create_group_conversation', {
      p_conv_id: newConvId,
      p_name: name,
      p_member_ids: memberIds,
    })

    if (convErr) {
      toast({ title: 'Error', description: 'Failed to create group chat.', variant: 'destructive' })
      setCreatingGroup(false)
      return
    }

    setGroupDialogOpen(false)
    setCreatingGroup(false)
    await loadConversations()
    setSelectedConvId(newConvId)
  }

  // ── Open DM dialog — loads messageable users based on role ─
  async function openDmDialog() {
    if (!profile?.id) return

    let profilesQuery = supabase
      .from('profiles')
      .select('id, full_name, avatar_url, role')
      .neq('id', profile.id)

    // Filter by which roles this user can message
    if (role === 'tutor') {
      // Tutors can message parents, students, and admins
      profilesQuery = profilesQuery.in('role', ['parent', 'student', 'admin'])
    } else if (role !== 'admin') {
      // Non-admin, non-tutor (parents): message admins only for now;
      // approved tutors are fetched separately below
      profilesQuery = profilesQuery.eq('role', 'admin')
    }
    // admin sees everyone (no role filter)

    const { data: profileRows } = await profilesQuery.order('full_name')

    // For parents: also include approved tutors (fetched via tutor_profiles)
    let approvedTutorProfiles: typeof profileRows = []
    if (role === 'parent') {
      const { data: approvedRows } = await supabase
        .from('tutor_profiles')
        .select('user_id, profile:profiles!tutor_profiles_user_id_fkey ( id, full_name, avatar_url, role )')
        .eq('application_status', 'approved')
        .eq('is_active', true)
        .neq('user_id', profile.id)
      approvedTutorProfiles = (approvedRows ?? [])
        .filter((t) => t.profile)
        .map((t) => t.profile as { id: string; full_name: string; avatar_url: string | null; role: string })
    }

    // For parents/tutors, mark who they've interacted with before (booked)
    let bookedIds = new Set<string>()
    if (role === 'parent' || role === 'tutor') {
      const column = role === 'parent' ? 'booked_by_parent_id' : 'tutor_id'
      const otherColumn = role === 'parent' ? 'tutor_id' : 'booked_by_parent_id'
      const { data: bookingRows } = await supabase
        .from('bookings')
        .select(otherColumn)
        .eq(column, profile.id)
        .in('status', ['confirmed', 'completed'])
      bookedIds = new Set((bookingRows ?? []).map((b) => (b as Record<string, string>)[otherColumn]).filter(Boolean))
    }

    // Merge base profiles with approved tutor profiles (for parents), deduplicating by id
    const seenIds = new Set<string>()
    const allRows = [...(profileRows ?? []), ...approvedTutorProfiles].filter((p) => {
      if (seenIds.has(p.id)) return false
      seenIds.add(p.id)
      return true
    })

    const opts: UserOption[] = allRows
      .map((p) => ({
        userId: p.id,
        userName: p.full_name,
        userAvatarUrl: p.avatar_url,
        userRole: p.role,
        bookedBefore: bookedIds.has(p.id),
      }))
      .sort((a, b) => {
        if (a.bookedBefore && !b.bookedBefore) return -1
        if (!a.bookedBefore && b.bookedBefore) return 1
        return a.userName.localeCompare(b.userName)
      })

    setUserOptions(opts)
    setDmSearchQuery('')
    setDmDialogOpen(true)
  }

  // ── Quick shortcut: pending tutor messages admin directly ─
  async function messageAdminDirect() {
    if (!profile?.id) return
    const { data: adminProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('role', 'admin')
      .limit(1)
      .single()
    if (!adminProfile) {
      toast({ title: 'No admin found', variant: 'destructive' })
      return
    }
    await findOrCreateDm(adminProfile.id)
  }

  // ── Render ─────────────────────────────────────────────────
  return (
    <div className="flex h-[calc(100vh-4rem)] overflow-hidden rounded-lg border bg-background">
      {/* ── Sidebar ── */}
      <aside className="flex w-72 shrink-0 flex-col border-r">
        <div className="border-b px-4 py-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Messages</h2>
          <div className="flex gap-1">
            {/* Approved tutor: DM button + group chat button */}
            {role === 'tutor' && !tutorPendingApproval && (
              <>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  title="New direct message"
                  onClick={openDmDialog}
                >
                  <UserPlus className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  title="New group chat"
                  onClick={openGroupDialog}
                >
                  <Users className="h-4 w-4" />
                </Button>
              </>
            )}
            {/* Pending tutor: only the message-admin shortcut */}
            {role === 'tutor' && tutorPendingApproval && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                title="Message admin"
                onClick={messageAdminDirect}
              >
                <ShieldAlert className="h-4 w-4" />
              </Button>
            )}
            {/* Parent and admin: DM button */}
            {(role === 'parent' || role === 'admin') && (
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                title="New direct message"
                onClick={openDmDialog}
              >
                <UserPlus className="h-4 w-4" />
              </Button>
            )}
            {/* Students: no DM button — only group chats from bookings */}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {loadingConvs ? (
            <div className="animate-pulse space-y-3 p-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-muted" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-28 rounded bg-muted" />
                    <div className="h-2.5 w-40 rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-sm text-muted-foreground gap-2">
              <MessageSquare className="h-8 w-8 opacity-40" />
              <p>No conversations yet.</p>
              {role === 'tutor' && tutorPendingApproval && (
                <p className="text-xs">Your account is pending approval. Use the button above to message the admin team.</p>
              )}
              {role === 'tutor' && !tutorPendingApproval && (
                <p className="text-xs">Start a new message or create a group chat using the buttons above.</p>
              )}
              {role === 'parent' && (
                <p className="text-xs">Start a conversation using the button above.</p>
              )}
              {role === 'admin' && (
                <p className="text-xs">Start a conversation with any user using the button above.</p>
              )}
              {role === 'student' && (
                <p className="text-xs">Your lesson group chats will appear here once a booking is confirmed.</p>
              )}
            </div>
          ) : (
            <div className="space-y-0.5">
              {conversations.map((conv) => (
                <ConversationItem
                  key={conv.id}
                  conv={conv}
                  selected={selectedConvId === conv.id}
                  onClick={() => setSelectedConvId(conv.id)}
                />
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* ── Chat thread ── */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {tutorPendingApproval && (
          <div className="border-b bg-amber-50 px-4 py-2 text-xs text-amber-700 flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            Your account is pending approval. You can only message the admin team until approved.
          </div>
        )}
        {selectedConv ? (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 border-b px-6 py-3">
              <Avatar className="h-9 w-9">
                <AvatarImage src={selectedConv.displayAvatarUrl ?? undefined} />
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {selectedConv.type === 'group'
                    ? <Users className="h-4 w-4" />
                    : getInitials(selectedConv.displayName)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-semibold">{selectedConv.displayName}</p>
                {selectedConv.type === 'group' && (
                  <p className="text-xs text-muted-foreground">
                    {selectedConv.members.length} members: {selectedConv.members.map((m) => m.profile?.full_name ?? '?').join(', ')}
                  </p>
                )}
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto bg-background/50 px-6 py-4">
              {loadingMsgs ? (
                <div className="flex h-full items-center justify-center">
                  <p className="text-sm text-muted-foreground">Loading messages…</p>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
                  <MessageSquare className="h-10 w-10 opacity-30" />
                  <p className="text-sm">No messages yet. Say hello!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((msg) => (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      isMine={msg.sender_id === profile?.id}
                      isGroupChat={selectedConv?.type === 'group'}
                      isEditing={editingMsgId === msg.id}
                      editDraft={editDraft}
                      onEditStart={() => { setEditingMsgId(msg.id); setEditDraft(msg.content) }}
                      onEditChange={setEditDraft}
                      onEditSave={saveEdit}
                      onEditCancel={() => setEditingMsgId(null)}
                      onImageClick={setLightboxUrl}
                    />
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Input */}
            <div className="border-t">
              {/* Pending attachments preview strip */}
              {pendingFiles.length > 0 && (
                <div className="flex items-center gap-2 px-4 py-2 border-b overflow-x-auto">
                  {pendingFiles.map((pf) => (
                    <div key={pf.id} className="relative shrink-0 group/thumb">
                      {pf.previewUrl ? (
                        <img
                          src={pf.previewUrl}
                          alt=""
                          className="h-16 w-16 rounded-lg object-cover border bg-muted"
                        />
                      ) : (
                        <div className="h-16 w-16 rounded-lg border bg-muted flex flex-col items-center justify-center gap-1 px-1">
                          <Paperclip className="h-4 w-4 text-muted-foreground shrink-0" />
                          <span className="text-[9px] text-muted-foreground truncate w-full text-center">
                            {pf.file.name}
                          </span>
                        </div>
                      )}
                      <button
                        onClick={() => removePendingFile(pf.id)}
                        className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover/thumb:opacity-100 transition-opacity"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground pr-1">
                    {pendingFiles.length}/10
                  </span>
                </div>
              )}

              <div className="flex items-end gap-2 px-4 py-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleFileUpload}
                  accept="*/*"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  disabled={sendingFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 text-muted-foreground mb-0.5"
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
                <textarea
                  ref={textareaRef}
                  placeholder={pendingFiles.length > 0 ? 'Add a caption… (optional)' : 'Type a message…'}
                  value={newMessage}
                  rows={1}
                  disabled={sendingFile}
                  className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm leading-normal placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 min-h-[40px] max-h-[120px]"
                  onChange={(e) => {
                    setNewMessage(e.target.value)
                    e.target.style.height = 'auto'
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`
                  }}
                  onKeyDown={handleKeyDown}
                  onPaste={handlePaste}
                />
                <Button
                  size="icon"
                  type="button"
                  onClick={sendMessage}
                  disabled={(!newMessage.trim() && pendingFiles.length === 0) || sendingFile}
                  className="shrink-0 mb-0.5"
                >
                  {sendingFile
                    ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                    : <Send className="h-4 w-4" />
                  }
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
            <MessageSquare className="h-12 w-12 opacity-30" />
            <div>
              <p className="font-medium">Select a conversation</p>
              <p className="text-sm">Choose one from the list to start messaging.</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Group chat creation dialog (tutor) ── */}
      <Dialog open={groupDialogOpen} onOpenChange={setGroupDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Group Chat</DialogTitle>
          </DialogHeader>
          {bookingOptions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              You have no confirmed bookings to create a group chat from.
            </p>
          ) : (
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Select booking</Label>
                <div className="max-h-48 overflow-y-auto space-y-1.5 rounded border p-2">
                  {bookingOptions.map((opt) => (
                    <button
                      key={opt.bookingId}
                      onClick={() => setSelectedBookingOption(opt.bookingId)}
                      className={cn(
                        'w-full rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-accent',
                        selectedBookingOption === opt.bookingId && 'bg-accent font-medium'
                      )}
                    >
                      <p className="font-medium">{opt.studentName}</p>
                      <p className="text-xs text-muted-foreground">
                        {opt.parentName ? `Parent: ${opt.parentName}` : 'No parent linked'}
                        {opt.slotTime ? ` · ${format(parseISO(opt.slotTime), 'd MMM yyyy')}` : ''}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="group-name">Group name (optional)</Label>
                <Input
                  id="group-name"
                  placeholder="e.g. Maths Lessons"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setGroupDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={createGroupChat}
              disabled={!selectedBookingOption || creatingGroup}
            >
              {creatingGroup ? 'Creating…' : 'Create Group Chat'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DM creation dialog (admin / tutor / parent) ── */}
      <Dialog open={dmDialogOpen} onOpenChange={setDmDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Message</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Search by name…"
            value={dmSearchQuery}
            onChange={(e) => setDmSearchQuery(e.target.value)}
            className="mt-1"
          />
          {(() => {
            const filtered = dmSearchQuery.trim()
              ? userOptions.filter((u) =>
                  u.userName.toLowerCase().includes(dmSearchQuery.toLowerCase())
                )
              : userOptions
            return filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground py-2">
                {dmSearchQuery ? 'No users match your search.' : 'No users available.'}
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5 rounded border p-2 my-2">
                {filtered.map((opt) => (
                  <button
                    key={opt.userId}
                    onClick={() => findOrCreateDm(opt.userId)}
                    disabled={creatingDm}
                    className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-accent transition-colors"
                  >
                    <Avatar className="h-8 w-8 shrink-0">
                      <AvatarImage src={opt.userAvatarUrl ?? undefined} />
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                        {getInitials(opt.userName)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="font-medium flex-1">{opt.userName}</span>
                    <Badge variant="outline" className="text-[10px] shrink-0 capitalize">{opt.userRole}</Badge>
                    {opt.bookedBefore && (
                      <Badge variant="secondary" className="text-[10px] shrink-0">Booked</Badge>
                    )}
                  </button>
                ))}
              </div>
            )
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDmDialogOpen(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Image lightbox ── */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
            onClick={() => setLightboxUrl(null)}
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full size"
            className="max-w-[92vw] max-h-[92vh] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  )
}
