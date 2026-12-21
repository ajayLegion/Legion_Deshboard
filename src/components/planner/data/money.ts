"use client";

import { registerStore } from "../kv";
import type { Tone } from "../store";

/** Change this to your currency symbol. */
export const CURRENCY = "$";
export const money = (n: number, dp = 0) => `${n < 0 ? "-" : ""}${CURRENCY}${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;

export type Cat = "food" | "transport" | "fun" | "home" | "health" | "shopping";

export const CATS: Record<Cat, { label: string; tone: Tone; color: string }> = {
  food: { label: "Food", tone: "coral", color: "#e5486a" },
  transport: { label: "Transport", tone: "sky", color: "#1d8fe1" },
  fun: { label: "Fun", tone: "violet", color: "#7c5cff" },
  home: { label: "Home", tone: "sun", color: "#f5a700" },
  health: { label: "Health", tone: "green", color: "#0e9f6e" },
  shopping: { label: "Shopping", tone: "pink", color: "#e0559b" },
};

export interface Jar {
  id: string;
  name: string;
  goal: number;
  saved: number;
  monthly: number;
  tone: Tone;
  emoji: string;
}

export interface Spend {
  id: string;
  label: string;
  amount: number;
  cat: Cat;
  at: string; // HH:MM
  date?: string; // YYYY-MM-DD
}

export interface Bill {
  id: string;
  name: string;
  amount: number;
  day: number; // day of month it's due
  tone: Tone;
  kind: "bill" | "sub";
  paidMonth: string | null; // "2026-12" when paid this month
}

export interface MoneyState {
  dailyBudget: number;
  jars: Jar[];
  spends: Spend[];
  bills: Bill[];
  months: { m: string; spent: number }[]; // last 6 months, oldest first
  monthBudget: number;
}

export const SEED: MoneyState = {
  dailyBudget: 0, monthBudget: 0, jars: [], spends: [], bills: [], months: [],
};

export const moneyStore = registerStore<MoneyState>("planner_money_v2", SEED);

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** The next date a bill falls due, today included. */
export function nextDue(day: number, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let due = new Date(now.getFullYear(), now.getMonth(), day);
  if (due < today) due = new Date(now.getFullYear(), now.getMonth() + 1, day);
  return due;
}

/** Days until a bill is next due (0 = today). */
export function daysUntil(day: number, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((nextDue(day, now).getTime() - today.getTime()) / 86400000);
}

/** A bill is paid when its next due date's month is marked paid. */
export const isPaid = (b: Bill, now = new Date()) => b.paidMonth === monthKey(nextDue(b.day, now));

export const moneyDateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function recordSpend(spend: Spend) {
  const date = spend.date ?? moneyDateKey();
  const month = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "short" });
  moneyStore.update((s) => {
    const existing = s.months.find((x) => x.m === month);
    const months = existing
      ? s.months.map((x) => x.m === month ? { ...x, spent: x.spent + spend.amount } : x)
      : [...s.months, { m: month, spent: spend.amount }].slice(-6);
    return { ...s, spends: [...s.spends, { ...spend, date }], months };
  });
}

export function spentToday(s: MoneyState, date = moneyDateKey()) {
  return s.spends.filter((x) => !x.date || x.date === date).reduce((n, x) => n + x.amount, 0);
}

/** Small summary for the Today page. */
export function moneySummary(s: MoneyState, now = new Date()) {
  const leftToday = s.dailyBudget - spentToday(s);
  const upcoming = s.bills
    .filter((b) => !isPaid(b, now))
    .map((b) => ({ name: b.name, days: daysUntil(b.day, now), amount: b.amount }))
    .sort((a, b) => a.days - b.days);
  const goal = s.jars.reduce((n, j) => n + j.goal, 0);
  const saved = s.jars.reduce((n, j) => n + Math.min(j.saved, j.goal), 0);
  return {
    leftToday,
    dailyBudget: s.dailyBudget,
    nextBill: upcoming[0] ?? null,
    savedPct: goal ? Math.round((saved / goal) * 100) : 0,
  };
}

/** This month's spending by category, based on logged receipts. */
export const MONTH_BASE: Record<Cat, number> = { food: 0, transport: 0, fun: 0, home: 0, health: 0, shopping: 0 };
export function monthByCat(s: MoneyState, month = monthKey()) {
  const out = { ...MONTH_BASE };
  s.spends.filter((x) => !x.date || x.date.slice(0, 7) === month).forEach((x) => (out[x.cat] += x.amount));
  return out;
}
