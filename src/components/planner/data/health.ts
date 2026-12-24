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
  water: { glasses: number; goal: number; last: number }; // last sip, minutes from midnight
  workout: { name: string; exercises: Exercise[] };
  trainedThisWeek: Partial<Record<Muscle, string[]>>; // earlier days this week
  steps: { today: number; goal: number; week: number[] }; // Mon..Sun, today live
  sleep: { bed: number; wake: number; nights: number[] }; // minutes; last 7 nights in hours
  plate: { veg: number; protein: number; grains: number; fruit: number };
  meals: Meal[];
  bought: string[]; // ticked grocery items
}

export const PLATE_GOAL = { veg: 3, protein: 2, grains: 2, fruit: 2 };

export const SEED: HealthState = {
  v: 1,
  water: { glasses: 0, goal: 8, last: 0 },
  workout: { name: "", exercises: [] },
  trainedThisWeek: {},
  steps: { today: 0, goal: 10000, week: [] },
  sleep: { bed: 0, wake: 0, nights: [] },
  plate: { veg: 0, protein: 0, grains: 0, fruit: 0 },
  meals: [], bought: [],
};

export const healthStore = registerStore<HealthState>("planner_health_v2", SEED);

/** Old or partially saved records can contain a zero water goal. */
export function waterGoal(water: HealthState["water"]) {
  return Number.isFinite(water.goal) && water.goal > 0 ? water.goal : SEED.water.goal;
}

export function healthSummary(s: HealthState) {
  const workoutTotal = s.workout.exercises.reduce((n, e) => n + e.sets, 0);
  const workoutDone = s.workout.exercises.reduce((n, e) => n + Math.min(e.done, e.sets), 0);
  return {
    glasses: s.water.glasses,
    glassGoal: waterGoal(s.water),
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
