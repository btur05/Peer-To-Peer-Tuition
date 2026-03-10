"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { formatCurrency } from "@/lib/utils";
import type { TutorProfile, Profile } from "@/types";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";

interface TutorWithProfile extends Profile {
  tutor_profile: TutorProfile;
}

interface ChildLink {
  student_id: string;
  student: { full_name: string };
}

export default function BookLessonForm() {
  const [tutors, setTutors] = useState<TutorWithProfile[]>([]);
  const [children, setChildren] = useState<ChildLink[]>([]);
  const [selectedTutor, setSelectedTutor] = useState<TutorWithProfile | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [duration, setDuration] = useState(60);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const supabase = createClient();
  const router = useRouter();

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setCurrentUserId(user.id);

      // Load approved tutors
      const { data: tutorProfiles } = await supabase
        .from("tutor_profiles")
        .select("*, profile:profile_id(*)")
        .eq("status", "approved")
        .order("average_rating", { ascending: false });

      if (tutorProfiles) {
        // Map to include profile info
        const mapped = tutorProfiles.map((tp) => ({
          ...(tp.profile as Profile),
          tutor_profile: tp as TutorProfile,
        }));
        setTutors(mapped as TutorWithProfile[]);
      }

      // Load children
      const { data: links } = await supabase
        .from("parent_student_links")
        .select("student_id, student:student_id(full_name)")
        .eq("parent_id", user.id);

      if (links) setChildren(links as ChildLink[]);
      if (links?.length === 1) setSelectedStudent(links[0].student_id);
    };
    load();
  }, [supabase]);

  const cost =
    selectedTutor
      ? Math.round(
          (selectedTutor.tutor_profile.hourly_rate * (duration / 60)) * 100
        )
      : 0;

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTutor || !selectedStudent || !currentUserId) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tutor_id: selectedTutor.user_id,
          student_id: selectedStudent,
          booked_by_parent_id: currentUserId,
          subject,
          scheduled_at: new Date(scheduledAt).toISOString(),
          duration_minutes: duration,
          notes: notes || undefined,
        }),
      });

      const result = await res.json();

      if (!res.ok) {
        setError(result.error);
        setLoading(false);
        return;
      }

      // If tutor has Stripe, initiate payment
      if (
        result.data.payment_intent_client_secret &&
        process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
      ) {
        const stripe = await loadStripe(
          process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
        );
        if (stripe) {
          await stripe.confirmPayment({
            clientSecret: result.data.payment_intent_client_secret,
            confirmParams: {
              return_url: `${window.location.origin}/parent?booking=success`,
            },
          });
        }
      } else {
        router.push("/parent?booking=success");
        router.refresh();
      }
    } catch {
      setError("An unexpected error occurred. Please try again.");
    }
    setLoading(false);
  };

  const minDateTime = new Date();
  minDateTime.setHours(minDateTime.getHours() + 2);
  const minDateTimeStr = minDateTime.toISOString().slice(0, 16);

  return (
    <form onSubmit={handleBook} className="space-y-6">
      {/* Select Child */}
      {children.length > 1 && (
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700">Select Child</label>
          <select
            value={selectedStudent}
            onChange={(e) => setSelectedStudent(e.target.value)}
            required
            className="input"
          >
            <option value="">Choose a child...</option>
            {children.map((c) => (
              <option key={c.student_id} value={c.student_id}>
                {(c.student as { full_name: string }).full_name}
              </option>
            ))}
          </select>
        </div>
      )}
      {children.length === 0 && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-700">
          You need to link a child before booking.{" "}
          <a href="/parent/children" className="underline">
            Link a child
          </a>
        </div>
      )}

      {/* Select Tutor */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-gray-700">Select Tutor</label>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {tutors.map((tutor) => (
            <button
              key={tutor.user_id}
              type="button"
              onClick={() => {
                setSelectedTutor(tutor);
                if (tutor.tutor_profile.subjects.length === 1) {
                  setSubject(tutor.tutor_profile.subjects[0]);
                }
              }}
              className={`w-full flex items-center justify-between rounded-xl border-2 p-3 text-left transition-all ${
                selectedTutor?.user_id === tutor.user_id
                  ? "border-brand-600 bg-brand-50"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <div>
                <p className="font-medium text-gray-900">{tutor.full_name}</p>
                <p className="text-xs text-gray-500">
                  {tutor.tutor_profile.subjects.slice(0, 3).join(", ")}
                </p>
                <div className="flex items-center gap-1 mt-1">
                  <span className="text-xs text-amber-500">
                    ★ {tutor.tutor_profile.average_rating.toFixed(1)}
                  </span>
                  <span className="text-xs text-gray-400">
                    ({tutor.tutor_profile.total_reviews} reviews)
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="font-semibold text-gray-900">
                  {formatCurrency(tutor.tutor_profile.hourly_rate * 100)}/hr
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Subject */}
      {selectedTutor && (
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700">Subject</label>
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
            className="input"
          >
            <option value="">Select a subject...</option>
            {selectedTutor.tutor_profile.subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Date & Time */}
      <Input
        label="Date & Time"
        type="datetime-local"
        value={scheduledAt}
        onChange={(e) => setScheduledAt(e.target.value)}
        min={minDateTimeStr}
        required
      />

      {/* Duration */}
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-700">Duration</label>
        <select
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
          className="input"
        >
          <option value={30}>30 minutes</option>
          <option value={45}>45 minutes</option>
          <option value={60}>1 hour</option>
          <option value={90}>1.5 hours</option>
          <option value={120}>2 hours</option>
        </select>
      </div>

      {/* Notes */}
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-700">Notes (optional)</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Any specific topics or requirements..."
          className="input resize-none"
        />
      </div>

      {/* Price summary */}
      {selectedTutor && cost > 0 && (
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-4">
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">
              {formatCurrency(selectedTutor.tutor_profile.hourly_rate * 100)}/hr ×{" "}
              {duration / 60}h
            </span>
            <span className="font-semibold text-gray-900">{formatCurrency(cost)}</span>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <Button
        type="submit"
        className="w-full"
        size="lg"
        loading={loading}
        disabled={!selectedTutor || !selectedStudent || !subject || !scheduledAt}
      >
        Book &amp; Pay {cost > 0 ? formatCurrency(cost) : ""}
      </Button>
    </form>
  );
}
