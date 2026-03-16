import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, CheckCircle, ChevronLeft, ChevronRight, Clock, Phone } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuthStore } from '../../store/authStore'
import { useToast } from '../../hooks/use-toast'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Label } from '../../components/ui/label'
import { Textarea } from '../../components/ui/textarea'
import { Badge } from '../../components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card'
import type { ApplicationStatus } from '../../types/database'

// ─────────────────────────────────────────────────────────────
// Questions
// ─────────────────────────────────────────────────────────────

const QUESTIONS = [
  {
    key: 'subjects' as const,
    title: 'Subjects & Levels',
    question: 'Which subjects do you offer tutoring in, and at what levels?',
    hint: 'e.g. GCSE Maths, A-Level Biology, KS3 English, 11+ preparation',
    multiline: true,
    isPhone: false,
  },
  {
    key: 'qualifications' as const,
    title: 'Qualifications',
    question: 'What relevant qualifications or degrees do you hold?',
    hint: 'e.g. BSc Mathematics (University of Manchester), PGCE, QTS',
    multiline: true,
    isPhone: false,
  },
  {
    key: 'experience' as const,
    title: 'Tutoring Experience',
    question: 'Describe your tutoring or teaching experience. How long have you been tutoring?',
    hint: 'e.g. 3 years private tutoring in Maths and Physics, previously a secondary school teacher',
    multiline: true,
    isPhone: false,
  },
  {
    key: 'teaching_style' as const,
    title: 'Teaching Style',
    question: 'How would you describe your teaching approach? How do you keep students engaged?',
    hint: "e.g. I tailor each session to the student's learning style and use worked examples...",
    multiline: true,
    isPhone: false,
  },
  {
    key: 'struggling_students' as const,
    title: 'Supporting Students',
    question: 'How do you identify and support a student who is struggling to grasp a topic?',
    hint: 'e.g. I break the topic into smaller steps, use alternative explanations and visual aids...',
    multiline: true,
    isPhone: false,
  },
  {
    key: 'availability' as const,
    title: 'Availability',
    question: 'What days and times are you typically available for tutoring sessions?',
    hint: 'e.g. Weekday evenings (5–9 pm), Saturday mornings, flexible during school holidays',
    multiline: true,
    isPhone: false,
  },
  {
    key: 'phone' as const,
    title: 'Contact Number',
    question:
      'Please provide your phone number. We will contact you on this number to arrange a short verbal interview before your application is approved.',
    hint: 'e.g. 07700 900000',
    multiline: false,
    isPhone: true,
  },
]

type QuestionKey = (typeof QUESTIONS)[number]['key']
type Answers = Record<QuestionKey, string>

const EMPTY_ANSWERS: Answers = {
  subjects: '',
  qualifications: '',
  experience: '',
  teaching_style: '',
  struggling_students: '',
  availability: '',
  phone: '',
}

// ─────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────

export default function TutorApplication() {
  const { profile } = useAuthStore()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [status, setStatus] = useState<ApplicationStatus | null>(null)
  const [hasAnswers, setHasAnswers] = useState(false)
  const [checkLoading, setCheckLoading] = useState(true)

  // Step: 0 = intro, 1–N = questions, N+1 = review
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Answers>(EMPTY_ANSWERS)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!profile?.id) return
    supabase
      .from('tutor_profiles')
      .select('application_status, interview_answers')
      .eq('user_id', profile.id)
      .single()
      .then(({ data }) => {
        if (data) {
          setStatus(data.application_status as ApplicationStatus)
          setHasAnswers(!!data.interview_answers)
        }
        setCheckLoading(false)
      })
  }, [profile?.id])

  // Already approved → go to dashboard
  useEffect(() => {
    if (status === 'approved') navigate('/tutor', { replace: true })
  }, [status, navigate])

  async function handleSubmit() {
    if (!profile?.id) return
    // Validate all answers filled
    const missing = QUESTIONS.find((q) => !answers[q.key].trim())
    if (missing) {
      toast({ title: 'Please answer all questions', description: `Missing: ${missing.title}`, variant: 'destructive' })
      return
    }

    setSubmitting(true)
    const { error } = await supabase
      .from('tutor_profiles')
      .upsert(
        { user_id: profile.id, interview_answers: answers },
        { onConflict: 'user_id' }
      )

    if (error) {
      toast({ title: 'Submission failed', description: error.message, variant: 'destructive' })
      setSubmitting(false)
      return
    }

    setSubmitted(true)
    setSubmitting(false)
  }

  // ── Loading ────────────────────────────────────────────────
  if (checkLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  // ── Already submitted or just submitted ───────────────────
  if (submitted || hasAnswers) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Application Submitted</h1>
            <p className="mt-2 text-gray-600">
              Thank you for completing your application. Our team will review your answers and
              contact you on the phone number you provided to arrange a short verbal interview.
            </p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-left text-sm text-amber-800">
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Your account is pending approval. While you wait you can message the admin team if
                you have any questions.
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Button onClick={() => navigate('/tutor/chat')} variant="outline" className="w-full">
              Message Admin
            </Button>
            <Button onClick={() => navigate('/tutor')} className="w-full">
              Go to Dashboard
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const totalSteps = QUESTIONS.length + 1 // questions + review step
  const currentQuestion = step >= 1 && step <= QUESTIONS.length ? QUESTIONS[step - 1] : null
  const currentAnswer = currentQuestion ? answers[currentQuestion.key] : ''
  const isLastQuestion = step === QUESTIONS.length
  const isReview = step === QUESTIONS.length + 1

  function canProceed() {
    if (step === 0) return true
    if (currentQuestion) return currentAnswer.trim().length > 0
    return true
  }

  function handleNext() {
    if (step === 0) { setStep(1); return }
    if (isLastQuestion) { setStep(QUESTIONS.length + 1); return }
    setStep((s) => s + 1)
  }

  // ── Intro screen ──────────────────────────────────────────
  if (step === 0) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg space-y-6">
          <div className="flex items-center justify-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600">
              <BookOpen className="h-6 w-6 text-white" />
            </div>
            <span className="text-2xl font-bold text-gray-900">TutorConnect</span>
          </div>

          <Card className="shadow-lg">
            <CardHeader className="text-center">
              <Badge className="mx-auto mb-2 w-fit" variant="outline">
                Tutor Application
              </Badge>
              <CardTitle className="text-2xl">Welcome, {profile?.full_name}!</CardTitle>
              <CardDescription className="mt-2 text-base">
                Before you can start tutoring, please answer the following{' '}
                {QUESTIONS.length} questions so we can learn about you. It takes around 5 minutes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border bg-muted/30 p-4 text-sm text-muted-foreground space-y-2">
                <p className="font-medium text-foreground">What happens next?</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Complete this short questionnaire</li>
                  <li>Our team reviews your answers</li>
                  <li>We'll call you to conduct a brief verbal interview</li>
                  <li>Your account is approved — you're ready to tutor!</li>
                </ol>
              </div>
              <Button className="w-full" onClick={handleNext}>
                Start Application
                <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  // ── Review screen ─────────────────────────────────────────
  if (isReview) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg space-y-4">
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle>Review Your Application</CardTitle>
              <CardDescription>Check your answers before submitting.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {QUESTIONS.map((q, idx) => (
                <div key={q.key} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {q.title}
                    </p>
                    <button
                      className="text-xs text-blue-600 hover:underline"
                      onClick={() => setStep(idx + 1)}
                    >
                      Edit
                    </button>
                  </div>
                  <p className="rounded-md border bg-muted/20 px-3 py-2 text-sm whitespace-pre-wrap">
                    {answers[q.key] || (
                      <span className="italic text-muted-foreground">Not answered</span>
                    )}
                  </p>
                </div>
              ))}

              <div className="flex gap-3 pt-2">
                <Button
                  variant="outline"
                  onClick={() => setStep(QUESTIONS.length)}
                  className="flex-1"
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Back
                </Button>
                <Button onClick={handleSubmit} disabled={submitting} className="flex-1">
                  {submitting ? 'Submitting…' : 'Submit Application'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  // ── Question step ─────────────────────────────────────────
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg space-y-4">
        {/* Progress bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>
              Question {step} of {QUESTIONS.length}
            </span>
            <span>{Math.round((step / totalSteps) * 100)}% complete</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${(step / totalSteps) * 100}%` }}
            />
          </div>
        </div>

        <Card className="shadow-lg">
          <CardHeader>
            <div className="mb-1 flex items-center gap-2">
              {currentQuestion?.isPhone && <Phone className="h-4 w-4 text-muted-foreground" />}
              <Badge variant="outline" className="text-xs">
                {currentQuestion?.title}
              </Badge>
            </div>
            <CardTitle className="text-xl leading-snug">{currentQuestion?.question}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="answer" className="sr-only">
                Answer
              </Label>
              {currentQuestion?.multiline ? (
                <Textarea
                  id="answer"
                  placeholder={currentQuestion.hint}
                  value={currentAnswer}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [currentQuestion.key]: e.target.value }))
                  }
                  rows={4}
                  className="resize-none"
                  autoFocus
                />
              ) : (
                <Input
                  id="answer"
                  type={currentQuestion?.isPhone ? 'tel' : 'text'}
                  placeholder={currentQuestion?.hint}
                  value={currentAnswer}
                  onChange={(e) =>
                    currentQuestion &&
                    setAnswers((prev) => ({ ...prev, [currentQuestion.key]: e.target.value }))
                  }
                  autoFocus
                />
              )}
              <p className="text-xs text-muted-foreground">{currentQuestion?.hint}</p>
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => setStep((s) => s - 1)}
                className="flex-1"
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                Back
              </Button>
              <Button onClick={handleNext} disabled={!canProceed()} className="flex-1">
                {isLastQuestion ? 'Review Answers' : 'Next'}
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
