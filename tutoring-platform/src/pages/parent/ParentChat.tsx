import { useLocation } from 'react-router-dom'
import ChatUI from '../../components/chat/ChatUI'

export default function ParentChat() {
  const { state } = useLocation()
  return <ChatUI role="parent" initialDmTargetId={state?.dmTutorId} />
}
