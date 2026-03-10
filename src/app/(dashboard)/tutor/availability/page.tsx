"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Button from "@/components/ui/Button";
import { getDayName } from "@/lib/utils";
import type { TutorAvailability } from "@/types";
import { Plus, Trash2 } from "lucide-react";

export default function TutorAvailabilityPage() {
  const [slots, setSlots] = useState<TutorAvailability[]>([]);
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const supabase = createClient();

  const load = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);

    const { data } = await supabase
      .from("tutor_availability")
      .select("*")
      .eq("tutor_id", user.id)
      .eq("is_recurring", true)
      .order("day_of_week")
      .order("start_time");

    if (data) setSlots(data as TutorAvailability[]);
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setLoading(true);

    await supabase.from("tutor_availability").insert({
      tutor_id: userId,
      day_of_week: dayOfWeek,
      start_time: startTime,
      end_time: endTime,
      is_recurring: true,
    });

    await load();
    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    await supabase.from("tutor_availability").delete().eq("id", id);
    await load();
  };

  // Group slots by day
  const byDay = slots.reduce<Record<number, TutorAvailability[]>>((acc, slot) => {
    const day = slot.day_of_week ?? 0;
    if (!acc[day]) acc[day] = [];
    acc[day].push(slot);
    return acc;
  }, {});

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Availability</h2>
        <p className="text-gray-500 mt-1">
          Set your recurring weekly availability so parents can book lessons.
        </p>
      </div>

      {/* Add slot form */}
      <div className="card p-5">
        <h3 className="font-semibold text-gray-900 mb-4">Add Time Slot</h3>
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600">Day</label>
            <select
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(Number(e.target.value))}
              className="input w-32"
            >
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <option key={d} value={d}>
                  {getDayName(d)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600">From</label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="input w-28"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-gray-600">Until</label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="input w-28"
            />
          </div>
          <Button type="submit" loading={loading}>
            <Plus className="h-4 w-4" />
            Add Slot
          </Button>
        </form>
      </div>

      {/* Current availability */}
      <div className="space-y-4">
        {[1, 2, 3, 4, 5, 6, 0].map((day) => {
          const daySlots = byDay[day] ?? [];
          return (
            <div key={day} className="card p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-medium text-gray-900">{getDayName(day)}</h4>
                {daySlots.length === 0 && (
                  <span className="text-xs text-gray-400">No availability set</span>
                )}
              </div>
              {daySlots.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {daySlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="flex items-center gap-2 rounded-lg bg-brand-50 border border-brand-100 px-3 py-1.5"
                    >
                      <span className="text-sm font-medium text-brand-700">
                        {slot.start_time} – {slot.end_time}
                      </span>
                      <button
                        onClick={() => handleDelete(slot.id)}
                        className="text-brand-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
