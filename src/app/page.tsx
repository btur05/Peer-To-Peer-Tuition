import Link from "next/link";
import {
  BookOpen,
  Video,
  MessageSquare,
  Star,
  Users,
  Shield,
  ChevronRight,
  CheckCircle,
} from "lucide-react";

const features = [
  {
    icon: Video,
    title: "Live Video Lessons",
    description:
      "High-quality video sessions with screen sharing and interactive tools built right in.",
  },
  {
    icon: MessageSquare,
    title: "Instant Messaging",
    description:
      "Chat directly with your tutor, share homework, and exchange files anytime.",
  },
  {
    icon: BookOpen,
    title: "Resource Library",
    description:
      "Access past papers, worksheets, and curated materials for every subject.",
  },
  {
    icon: Star,
    title: "Verified Tutors",
    description:
      "All tutors are reviewed and approved by our admin team before they can teach.",
  },
  {
    icon: Users,
    title: "Parent Dashboard",
    description:
      "Parents can book lessons, monitor progress, and manage their children's accounts.",
  },
  {
    icon: Shield,
    title: "Secure Payments",
    description:
      "Safe, transparent payments via Stripe with a 24-hour cancellation policy.",
  },
];

const subjects = [
  "Mathematics", "English", "Science", "History",
  "French", "Spanish", "Physics", "Chemistry",
  "Biology", "Geography", "Computer Science", "Economics",
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <nav className="sticky top-0 z-40 border-b border-gray-100 bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-brand-600 flex items-center justify-center">
              <span className="text-white font-bold text-sm">T</span>
            </div>
            <span className="font-bold text-gray-900 text-lg">TutorHub</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 transition-colors"
            >
              Get started
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-50 to-indigo-50 py-20 sm:py-32">
        <div className="mx-auto max-w-6xl px-4 text-center">
          <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-6xl">
            Expert tutoring,
            <span className="text-brand-600"> personalised</span> for you
          </h1>
          <p className="mt-6 text-lg text-gray-600 max-w-2xl mx-auto">
            Book one-to-one lessons with verified tutors. Attend live video classes,
            receive homework, and access a full resource library — all in one place.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/register?role=parent"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-base font-semibold text-white hover:bg-brand-700 transition-colors shadow-lg shadow-brand-200"
            >
              Book a lesson
              <ChevronRight className="h-5 w-5" />
            </Link>
            <Link
              href="/register?role=tutor"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-base font-semibold text-gray-700 border border-gray-300 hover:bg-gray-50 transition-colors"
            >
              Become a tutor
            </Link>
          </div>

          {/* Social proof */}
          <div className="mt-12 flex flex-wrap items-center justify-center gap-8">
            {[
              ["500+", "Expert tutors"],
              ["10,000+", "Lessons taught"],
              ["4.9★", "Average rating"],
            ].map(([stat, label]) => (
              <div key={label} className="text-center">
                <div className="text-2xl font-bold text-gray-900">{stat}</div>
                <div className="text-sm text-gray-500">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-gray-900">
              Everything you need to succeed
            </h2>
            <p className="mt-4 text-gray-600">
              A complete platform designed for students, parents, and tutors.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50">
                    <Icon className="h-5 w-5 text-brand-600" />
                  </div>
                  <h3 className="font-semibold text-gray-900">{f.title}</h3>
                  <p className="mt-2 text-sm text-gray-600">{f.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Subjects */}
      <section className="bg-gray-50 py-20">
        <div className="mx-auto max-w-6xl px-4 text-center">
          <h2 className="text-3xl font-bold text-gray-900">
            Popular subjects
          </h2>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            {subjects.map((subject) => (
              <span
                key={subject}
                className="rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm"
              >
                {subject}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-4xl px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-gray-900">How it works</h2>
          </div>
          <div className="grid sm:grid-cols-3 gap-8">
            {[
              {
                step: "1",
                title: "Create an account",
                desc: "Sign up as a student, parent, or tutor in under a minute.",
              },
              {
                step: "2",
                title: "Find your tutor",
                desc: "Browse verified tutors, check availability, and book a slot.",
              },
              {
                step: "3",
                title: "Start learning",
                desc: "Join the video lesson, chat, get homework, and track progress.",
              },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white font-bold text-lg">
                  {item.step}
                </div>
                <h3 className="font-semibold text-gray-900">{item.title}</h3>
                <p className="mt-2 text-sm text-gray-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-brand-600 py-16 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 text-center">
          <h2 className="text-3xl font-bold text-white">
            Ready to get started?
          </h2>
          <p className="mt-4 text-brand-200">
            Join thousands of students and tutors on TutorHub.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row justify-center gap-4">
            <Link
              href="/register?role=student"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-base font-semibold text-brand-700 hover:bg-brand-50 transition-colors"
            >
              <CheckCircle className="h-5 w-5" />
              I&apos;m a student
            </Link>
            <Link
              href="/register?role=parent"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-6 py-3 text-base font-semibold text-white border border-brand-400 hover:bg-brand-400 transition-colors"
            >
              <Users className="h-5 w-5" />
              I&apos;m a parent
            </Link>
            <Link
              href="/register?role=tutor"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-500 px-6 py-3 text-base font-semibold text-white border border-brand-400 hover:bg-brand-400 transition-colors"
            >
              <BookOpen className="h-5 w-5" />
              I&apos;m a tutor
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-100 py-8">
        <div className="mx-auto max-w-6xl px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded bg-brand-600 flex items-center justify-center">
              <span className="text-white font-bold text-xs">T</span>
            </div>
            <span className="font-semibold text-gray-900">TutorHub</span>
          </div>
          <p className="text-sm text-gray-500">
            © {new Date().getFullYear()} TutorHub. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
