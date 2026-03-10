"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import type { TutorProfile } from "@/types";
import { useRouter } from "next/navigation";

const SUBJECTS = [
  "Mathematics", "English", "Science", "History",
  "Physics", "Chemistry", "Biology", "French", "Spanish",
  "Geography", "Computer Science", "Economics",
];

export default function TutorProfilePage() {
  const [profile, setProfile] = useState<TutorProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [hourlyRate, setHourlyRate] = useState(0);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [qualifications, setQualifications] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [stripeLoading, setStripeLoading] = useState(false);

  const supabase = createClient();
  const router = useRouter();

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: p } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", user.id)
        .single();
      if (p) setFullName(p.full_name);

      const { data: tp } = await supabase
        .from("tutor_profiles")
        .select("*")
        .eq("user_id", user.id)
        .single();

      if (tp) {
        setProfile(tp as TutorProfile);
        setHeadline(tp.headline ?? "");
        setBio(tp.bio ?? "");
        setHourlyRate(tp.hourly_rate);
        setSubjects(tp.subjects ?? []);
        setQualifications(tp.qualifications ?? "");
        setExperienceYears(tp.experience_years);
      }
    };
    load();
  }, [supabase]);

  const toggleSubject = (s: string) => {
    setSubjects((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    await supabase
      .from("profiles")
      .update({ full_name: fullName })
      .eq("user_id", user.id);

    await supabase
      .from("tutor_profiles")
      .update({
        headline,
        bio,
        hourly_rate: hourlyRate,
        subjects,
        qualifications,
        experience_years: experienceYears,
      })
      .eq("user_id", user.id);

    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
    setLoading(false);
    router.refresh();
  };

  const handleStripeConnect = async () => {
    setStripeLoading(true);
    const res = await fetch("/api/payments/connect", { method: "POST" });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
    setStripeLoading(false);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">My Profile</h2>
        <p className="text-gray-500 mt-1">
          Update your profile details. Changes require admin approval.
        </p>
      </div>

      {/* Stripe Connect */}
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-gray-900">Payment Setup</h3>
            <p className="text-sm text-gray-500 mt-0.5">
              Connect your Stripe account to receive lesson payments.
            </p>
          </div>
          {profile?.stripe_account_id ? (
            <span className="text-sm text-green-600 font-medium">✓ Connected</span>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              loading={stripeLoading}
              onClick={handleStripeConnect}
            >
              Connect Stripe
            </Button>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="card p-6 space-y-5">
        <Input
          label="Full Name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
        <Input
          label="Headline"
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder="e.g. GCSE & A-Level Mathematics Specialist"
        />
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700">Bio</label>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={4}
            placeholder="Tell students about yourself, your teaching approach, and experience..."
            className="input resize-none"
          />
        </div>
        <Input
          label="Hourly Rate (£)"
          type="number"
          value={hourlyRate}
          onChange={(e) => setHourlyRate(Number(e.target.value))}
          min={0}
          step={0.5}
          required
        />
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-gray-700">Subjects</label>
          <div className="flex flex-wrap gap-2">
            {SUBJECTS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleSubject(s)}
                className={`rounded-full px-3 py-1 text-sm border transition-colors ${
                  subjects.includes(s)
                    ? "bg-brand-600 text-white border-brand-600"
                    : "bg-white text-gray-600 border-gray-200 hover:border-gray-400"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700">Qualifications</label>
          <textarea
            value={qualifications}
            onChange={(e) => setQualifications(e.target.value)}
            rows={3}
            placeholder="Degrees, certifications, and teaching qualifications..."
            className="input resize-none"
          />
        </div>
        <Input
          label="Years of Experience"
          type="number"
          value={experienceYears}
          onChange={(e) => setExperienceYears(Number(e.target.value))}
          min={0}
          max={50}
        />

        <div className="flex items-center gap-3">
          <Button type="submit" loading={loading}>
            Save Changes
          </Button>
          {saved && (
            <span className="text-sm text-green-600">✓ Changes saved!</span>
          )}
        </div>
      </form>
    </div>
  );
}
