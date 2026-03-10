"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { type UserRole } from "@/types";
import { cn } from "@/lib/utils";
import { GraduationCap, Users, BookOpen } from "lucide-react";

const roles: { value: UserRole; label: string; description: string; icon: React.ElementType }[] = [
  {
    value: "student",
    label: "Student",
    description: "I want to find a tutor and learn",
    icon: GraduationCap,
  },
  {
    value: "parent",
    label: "Parent",
    description: "I want to book lessons for my child",
    icon: Users,
  },
  {
    value: "tutor",
    label: "Tutor",
    description: "I want to teach and earn",
    icon: BookOpen,
  },
];

export default function RegisterPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaultRole = (searchParams.get("role") as UserRole) || "student";

  const [step, setStep] = useState<"role" | "details">("role");
  const [selectedRole, setSelectedRole] = useState<UserRole>(defaultRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const supabase = createClient();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    // Sign up the user
    const { data: authData, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role: selectedRole,
        },
      },
    });

    if (signUpError || !authData.user) {
      setError(signUpError?.message || "Registration failed");
      setLoading(false);
      return;
    }

    const userId = authData.user.id;

    // Create profile
    const { error: profileError } = await supabase.from("profiles").insert({
      user_id: userId,
      role: selectedRole,
      full_name: fullName,
      phone: phone || null,
    });

    if (profileError) {
      setError(profileError.message);
      setLoading(false);
      return;
    }

    // Create role-specific profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", userId)
      .single();

    if (profile) {
      if (selectedRole === "student") {
        await supabase
          .from("student_profiles")
          .insert({ user_id: userId, profile_id: profile.id });
      } else if (selectedRole === "parent") {
        await supabase
          .from("parent_profiles")
          .insert({ user_id: userId, profile_id: profile.id });
      } else if (selectedRole === "tutor") {
        await supabase
          .from("tutor_profiles")
          .insert({ user_id: userId, profile_id: profile.id, hourly_rate: 0, subjects: [] });
      }
    }

    router.push(`/${selectedRole}`);
    router.refresh();
  };

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-lg p-8">
        {step === "role" ? (
          <>
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-gray-900">Create an account</h1>
              <p className="mt-1 text-sm text-gray-600">
                Choose how you&apos;ll use TutorHub
              </p>
            </div>

            <div className="space-y-3">
              {roles.map((role) => {
                const Icon = role.icon;
                return (
                  <button
                    key={role.value}
                    type="button"
                    onClick={() => setSelectedRole(role.value)}
                    className={cn(
                      "w-full flex items-center gap-4 rounded-xl border-2 p-4 text-left transition-all",
                      selectedRole === role.value
                        ? "border-brand-600 bg-brand-50"
                        : "border-gray-200 hover:border-gray-300"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-xl flex-shrink-0",
                        selectedRole === role.value
                          ? "bg-brand-600 text-white"
                          : "bg-gray-100 text-gray-600"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">{role.label}</p>
                      <p className="text-sm text-gray-500">{role.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <Button
              className="w-full mt-6"
              onClick={() => setStep("details")}
            >
              Continue as {roles.find((r) => r.value === selectedRole)?.label}
            </Button>

            <p className="mt-4 text-center text-sm text-gray-600">
              Already have an account?{" "}
              <Link href="/login" className="font-medium text-brand-600 hover:text-brand-700">
                Sign in
              </Link>
            </p>
          </>
        ) : (
          <>
            <div className="mb-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStep("role")}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                ← Back
              </button>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Your details</h1>
                <p className="text-sm text-gray-600 capitalize">Registering as a {selectedRole}</p>
              </div>
            </div>

            <form onSubmit={handleRegister} className="space-y-4">
              <Input
                label="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jane Smith"
                required
              />
              <Input
                label="Email address"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                autoComplete="email"
              />
              <Input
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                required
                minLength={8}
                autoComplete="new-password"
              />
              <Input
                label="Phone number (optional)"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+44 7700 000000"
              />

              {selectedRole === "tutor" && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
                  Tutor applications are reviewed by our team before you can accept bookings.
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" loading={loading}>
                Create account
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
