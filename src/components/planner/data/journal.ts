"use client";

import { registerStore } from "../kv";

/**
 * Journal data: a mood + three gratitude lines per day, written entries,
 * and the focus sessions of earlier days this week (today's come from the
 * day store).
 */

export interface DayLog {
  mood: number; // 1..5
  grat: string[]; // up to three lines
}

export interface Entry {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  text: string;
  mood: number;
  tags: string[];
}

export interface JournalState {
  v: 1;
  days: Record<string, DayLog>;
  entries: Entry[];
  focusWeek: number[]; // sessions Mon..Sun (7 elements)
}

export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const MOOD_WORDS = ["Rough", "Low", "Okay", "Good", "Great"];
export const MOOD_COLOR = ["#e5486a", "#ff8a65", "#ffc53d", "#1d8fe1", "#0e9f6e"];
export const MOOD_SOFT = ["#ffe8ee", "#ffeee6", "#fff3d1", "#e3f1ff", "#e0f6ec"];

export function daysAgo(n: number, base = new Date()): string {
  const d = new Date(base);
  d.setDate(d.getDate() - n);
  return iso(d);
}

export const SEED: JournalState = {
  v: 1,
  days: {},
  entries: [],
  focusWeek: [0, 0, 0, 0, 0, 0, 0],
};

export const journalStore = registerStore<JournalState>("planner_journal_v2", SEED);

const defaultEntryTitles = new Set([
  "The deck finally has a spine",
  "Slow Monday",
  "Market with Ana",
  "Chapter 3 draft",
  "Saying no",
]);
const savedJournal = journalStore.get();
if (savedJournal.entries.some((entry) => defaultEntryTitles.has(entry.title))) {
  journalStore.update((state) => ({
    ...state,
    days: Object.fromEntries(
      Object.entries(state.days).filter(([, day]) => day.grat.some((line) => line.trim())),
    ),
    entries: state.entries.filter((entry) => !defaultEntryTitles.has(entry.title)),
    focusWeek: SEED.focusWeek,
  }));
}

/** For the Today page: lines written today and the gratitude streak. */
export function journalSummary(s: JournalState, today = new Date()) {
  const key = iso(today);
  const gratitudeToday = s.days[key]?.grat.filter((l) => l.trim()).length ?? 0;
  let streak = 0;
  const d = new Date(today);
  if (!gratitudeToday) d.setDate(d.getDate() - 1);
  while (s.days[iso(d)]?.grat.some((l) => l.trim())) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return { gratitudeToday, streak };
}

/** Mood stats for the last 30 days. */
export function moodLast30Days(s: JournalState, today = new Date()) {
  const points: { key: string; date: Date; mood: number | null }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const key = iso(d);
    points.push({ key, date: d, mood: s.days[key]?.mood ?? null });
  }
  const logged = points.filter((p): p is { key: string; date: Date; mood: number } => p.mood !== null);
  const average = logged.length
    ? Number((logged.reduce((sum, p) => sum + p.mood, 0) / logged.length).toFixed(1))
    : 0;
  const goodDays = logged.filter((p) => p.mood >= 4).length;
  return { points, average, goodDays };
}

/** Mood distribution across a calendar year. */
export function yearMoodCounts(s: JournalState, year = new Date().getFullYear()) {
  const counts = [0, 0, 0, 0, 0];
  const prefix = `${year}-`;
  for (const [dateKey, log] of Object.entries(s.days)) {
    if (dateKey.startsWith(prefix) && log.mood >= 1 && log.mood <= 5) {
      counts[log.mood - 1]++;
    }
  }
  const total = counts.reduce((a, b) => a + b, 0);
  return { counts, total };
}

export function collectTags(s: JournalState): string[] {
  return Array.from(new Set(s.entries.flatMap((e) => e.tags)));
}
