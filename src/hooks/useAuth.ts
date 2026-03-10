"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";
import type { Profile, TutorProfile } from "@/types";

interface AuthState {
  userId: string | null;
  profile: Profile | null;
  tutorProfile: TutorProfile | null;
  loading: boolean;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    userId: null,
    profile: null,
    tutorProfile: null,
    loading: true,
  });

  const supabase = createClient();

  useEffect(() => {
    const fetchUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setState({ userId: null, profile: null, tutorProfile: null, loading: false });
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user.id)
        .single();

      let tutorProfile = null;
      if (profile?.role === "tutor") {
        const { data } = await supabase
          .from("tutor_profiles")
          .select("*")
          .eq("user_id", user.id)
          .single();
        tutorProfile = data;
      }

      setState({
        userId: user.id,
        profile: profile as Profile | null,
        tutorProfile,
        loading: false,
      });
    };

    fetchUser();
  }, [supabase]);

  return state;
}
