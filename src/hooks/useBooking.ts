"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";
import type { Lesson } from "@/types";

export function useStudentLessons(studentId: string) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    if (!studentId) return;

    const load = async () => {
      const { data } = await supabase
        .from("lessons")
        .select("*, tutor:tutor_id(full_name, avatar_url)")
        .eq("student_id", studentId)
        .in("status", ["pending", "confirmed"])
        .gte("scheduled_at", new Date().toISOString())
        .order("scheduled_at", { ascending: true });

      if (data) setLessons(data as Lesson[]);
      setLoading(false);
    };

    load();
  }, [studentId, supabase]);

  return { lessons, loading };
}

export function useTutorLessons(tutorId: string) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    if (!tutorId) return;

    const load = async () => {
      const { data } = await supabase
        .from("lessons")
        .select("*, student:student_id(full_name, avatar_url)")
        .eq("tutor_id", tutorId)
        .order("scheduled_at", { ascending: false });

      if (data) setLessons(data as Lesson[]);
      setLoading(false);
    };

    load();
  }, [tutorId, supabase]);

  return { lessons, loading };
}
