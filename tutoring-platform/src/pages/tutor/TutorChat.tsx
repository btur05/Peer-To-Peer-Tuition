import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/authStore'
import ChatUI from '../../components/chat/ChatUI'

export default function TutorChat() {
  const { profile } = useAuthStore()
  const [pendingApproval, setPendingApproval] = useState(false)

  useEffect(() => {
    if (!profile?.id) return
    supabase
      .from('tutor_profiles')
      .select('application_status')
      .eq('user_id', profile.id)
      .single()
      .then(({ data }) => {
        setPendingApproval(data?.application_status !== 'approved')
      })
  }, [profile?.id])

  return <ChatUI role="tutor" tutorPendingApproval={pendingApproval} />
}
