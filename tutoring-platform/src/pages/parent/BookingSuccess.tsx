import { useEffect, useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { CheckCircle2, XCircle, Loader2, CalendarDays } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { Button } from '../../components/ui/button'

type State = 'loading' | 'success' | 'already' | 'error'

export default function BookingSuccess() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const sessionId = searchParams.get('session_id')

  const [state, setState] = useState<State>('loading')
  const [bookingsCreated, setBookingsCreated] = useState(0)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (!sessionId) {
      setState('error')
      setErrorMessage('No payment session found.')
      return
    }

    async function verifyAndCreate() {
      const { data, error } = await supabase.functions.invoke('verify-payment', {
        body: { sessionId },
      })

      if (error || !data?.success) {
        setState('error')
        setErrorMessage(data?.error ?? error?.message ?? 'Payment verification failed.')
        return
      }

      if (data.alreadyCreated) {
        setState('already')
      } else {
        setState('success')
        setBookingsCreated(data.bookingsCreated ?? 0)
      }
    }

    verifyAndCreate()
  }, [sessionId])

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="w-full max-w-md text-center space-y-6">
        {state === 'loading' && (
          <>
            <Loader2 className="h-14 w-14 text-primary animate-spin mx-auto" />
            <div>
              <h2 className="text-xl font-semibold">Confirming your payment…</h2>
              <p className="text-muted-foreground text-sm mt-1">
                Please wait while we set up your bookings.
              </p>
            </div>
          </>
        )}

        {(state === 'success' || state === 'already') && (
          <>
            <CheckCircle2 className="h-16 w-16 text-green-500 mx-auto" />
            <div>
              <h2 className="text-2xl font-bold">Payment successful!</h2>
              <p className="text-muted-foreground mt-2">
                {state === 'already'
                  ? 'Your bookings were already confirmed.'
                  : `${bookingsCreated} lesson${bookingsCreated !== 1 ? 's' : ''} booked and awaiting tutor confirmation.`}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button onClick={() => navigate('/parent')} className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4" />
                View My Bookings
              </Button>
              <Button variant="outline" onClick={() => navigate('/parent/book')}>
                Book More
              </Button>
            </div>
          </>
        )}

        {state === 'error' && (
          <>
            <XCircle className="h-16 w-16 text-destructive mx-auto" />
            <div>
              <h2 className="text-2xl font-bold">Something went wrong</h2>
              <p className="text-muted-foreground mt-2 text-sm">{errorMessage}</p>
              <p className="text-muted-foreground mt-1 text-xs">
                If your payment was taken, please contact support with your session ID:{' '}
                <span className="font-mono">{sessionId ?? 'N/A'}</span>
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button variant="outline" onClick={() => navigate('/parent/book')}>
                Try Again
              </Button>
              <Button onClick={() => navigate('/parent')}>Go to Dashboard</Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
