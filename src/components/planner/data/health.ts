"use client";

import { registerStore } from "../kv";

/**
 * Health: water, today's workout, steps, sleep and the week's meals.
 * Starts empty for each new user.
 */

export type Muscle = "shoulders" | "chest" | "arms" | "core" | "back" | "legs";

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  done: number; // sets finished
  muscles: Muscle[];
}

export interface Meal {
  id: string;
  day: number; // 0 = Monday
  name: string;
  items: string[];
  on: boolean; // in this week's plan
}

export interface HealthState {
  v: 1;
  water: { ml: number; goalMl: number; bottleMl: number; last: number; date: string; history: { date: string; ml: number }[] }; // daily intake and last bottle, minutes from midnight
  workout: { name: string; exercises: Exercise[] };
  trainedThisWeek: Partial<Record<Muscle, string[]>>; // earlier days this week
  steps: { today: number; goal: number; week: number[]; date: string }; // Mon..Sun, today live
  sleep: { bed: number; wake: number; nights: number[] }; // minutes; last 7 nights in hours
  plate: { veg: number; protein: number; grains: number; fruit: number };
  meals: Meal[];
  bought: string[]; // ticked grocery items
}

export const PLATE_GOAL = { veg: 3, protein: 2, grains: 2, fruit: 2 };
export const WATER_GOAL_ML = 2500;
export const WATER_BOTTLE_ML = 1000;

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function normalizeWater(value: unknown): HealthState["water"] {
  const water = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const ml = Number(water.ml);
  const glasses = Number(water.glasses);
  const last = Number(water.last);
  const date = typeof water.date === "string" ? water.date : localDateKey();
  const history = Array.isArray(water.history)
    ? water.history.filter((entry): entry is { date: string; ml: number } =>
        !!entry && typeof entry === "object" && typeof (entry as { date?: unknown }).date === "string" && Number.isFinite(Number((entry as { ml?: unknown }).ml)),
      )
    : [];
  return {
    ml: Number.isFinite(ml) && ml >= 0 ? ml : Number.isFinite(glasses) && glasses > 0 ? glasses * 250 : 0,
    goalMl: WATER_GOAL_ML,
    bottleMl: WATER_BOTTLE_ML,
    last: Number.isFinite(last) ? last : 0,
    date,
    history,
  };
}

export function waterForToday(value: unknown, now = new Date()): HealthState["water"] {
  const water = normalizeWater(value);
  const today = localDateKey(now);
  if (water.date === today) return water;
  const history = water.date < today
    ? [...water.history.filter((entry) => entry.date !== water.date), { date: water.date, ml: water.ml }]
    : water.history;
  return { ...water, ml: 0, last: 0, date: today, history: history.sort((a, b) => b.date.localeCompare(a.date)) };
}

export function stepsForToday(value: unknown, now = new Date()): HealthState["steps"] {
  const raw = value && typeof value === "object" ? value as Partial<HealthState["steps"]> : {};
  const date = typeof raw.date === "string" ? raw.date : "";
  const today = localDateKey(now);
  const week = Array.isArray(raw.week) ? raw.week.map((n) => Number.isFinite(Number(n)) ? Math.max(0, Number(n)) : 0) : [];
  return {
    today: date === today && Number.isFinite(Number(raw.today)) ? Math.max(0, Number(raw.today)) : 0,
    goal: Number.isFinite(Number(raw.goal)) && Number(raw.goal) > 0 ? Number(raw.goal) : 10000,
    week,
    date: today,
  };
}

export function formatLitres(ml: number) {
  const places = ml % 1000 === 0 ? 0 : ml % 100 === 0 ? 1 : 2;
  return (ml / 1000).toFixed(places).replace(/\.0$/, "").replace(/(\.\d)0$/, "$1");
}

export const SEED: HealthState = {
  v: 1,
  water: { ml: 0, goalMl: WATER_GOAL_ML, bottleMl: WATER_BOTTLE_ML, last: 0, date: localDateKey(), history: [] },
  workout: { name: "", exercises: [] },
  trainedThisWeek: {},
  steps: { today: 0, goal: 10000, week: [], date: localDateKey() },
  sleep: { bed: 0, wake: 0, nights: [] },
  plate: { veg: 0, protein: 0, grains: 0, fruit: 0 },
  meals: [], bought: [],
};

export const healthStore = registerStore<HealthState>("planner_health_v2", SEED);

const savedWater = waterForToday(healthStore.get().water);
const liveWater = healthStore.get().water;
if (JSON.stringify(liveWater) !== JSON.stringify(savedWater)) {
  healthStore.update((state) => ({ ...state, water: savedWater }));
}
const savedSteps = stepsForToday(healthStore.get().steps);
if (JSON.stringify(healthStore.get().steps) !== JSON.stringify(savedSteps)) {
  healthStore.update((state) => ({ ...state, steps: savedSteps }));
}

export function healthSummary(s: HealthState) {
  const workoutTotal = s.workout.exercises.reduce((n, e) => n + e.sets, 0);
  const workoutDone = s.workout.exercises.reduce((n, e) => n + Math.min(e.done, e.sets), 0);
  return {
    waterMl: normalizeWater(s.water).ml,
    waterGoalMl: WATER_GOAL_ML,
    bottleMl: WATER_BOTTLE_ML,
    steps: s.steps.today,
    stepGoal: s.steps.goal,
    sleepHours: sleepHours(s.sleep.bed, s.sleep.wake),
    workoutDone,
    workoutTotal,
  };
}

export function sleepHours(bed: number, wake: number) {
  const m = (wake - bed + 24 * 60) % (24 * 60);
  return Math.round((m / 60) * 10) / 10;
}
