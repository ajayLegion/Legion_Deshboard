"use client";

import { registerStore } from "../kv";
import type { Tone } from "../store";

/**
 * Calendar: your own events, plus everything other pages already know
 * (today's blocks, trips, birthdays, bills) gathered into one view.
 */
export type Kind = "me" | "Collage" | "family" | "health" | "money" | "trip";

export const KINDS: { id: Kind; label: string; tone: Tone }[] = [
  { id: "Collage", label: "Collage", tone: "blue" },
  { id: "me", label: "Me", tone: "violet" },
  { id: "family", label: "Family", tone: "pink" },
  { id: "health", label: "Health", tone: "green" },
  { id: "money", label: "Money", tone: "sun" },
  { id: "trip", label: "Trips", tone: "coral" },
];
export const KIND_TONE = Object.fromEntries(KINDS.map((k) => [k.id, k.tone])) as Record<Kind, Tone>;

export interface CalEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  start?: number; // minutes; missing = all day
  end?: number;
  kind: Kind;
  where?: string;
  weekly?: boolean; // repeats on this weekday
  task?: boolean; // a to-do with a date: shows a checkbox
  done?: boolean;
}

export interface ClassSlot {
  id: string;
  title: string;
  day: number; // Monday = 0 … Friday = 4
  start: number; // minutes from midnight
  end: number;
  where?: string;
}

export type ClassAttendanceStatus = "going" | "not-going" | "attended" | "absent";

export interface CalendarState {
  events: CalEvent[];
  classes?: ClassSlot[];
  classAttendance?: Record<string, ClassAttendanceStatus>;
}

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const CLASS_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
export const CLASS_TIME_SLOTS = [
  { start: 8 * 60 + 30, end: 9 * 60 + 25 },
  { start: 9 * 60 + 25, end: 10 * 60 + 20 },
  { start: 10 * 60 + 20, end: 10 * 60 + 40, label: "Break" },
  { start: 10 * 60 + 40, end: 11 * 60 + 35 },
  { start: 11 * 60 + 35, end: 12 * 60 + 30 },
  { start: 12 * 60 + 30, end: 13 * 60 + 30, label: "Lunch" },
  { start: 13 * 60 + 30, end: 14 * 60 + 25 },
  { start: 14 * 60 + 25, end: 15 * 60 + 20 },
  { start: 15 * 60 + 20, end: 16 * 60 + 15 },
];

export const classAttendanceKey = (date: string, classId: string) => `${date}:${classId}`;

export function classesForDate(state: CalendarState, date: string) {
  const day = (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
  if (day > 4) return [];
  return (state.classes ?? []).filter((item) => item.day === day).sort((a, b) => a.start - b.start);
}

const SEED: CalendarState = { events: [] };

export const calendarStore = registerStore<CalendarState>("planner_calendar_v2", SEED);
