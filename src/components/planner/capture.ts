"use client";

import { fmt, uid, update as updateDay, type Tone } from "./store";
import { calendarStore, iso, type Kind } from "./data/calendar";
import { CURRENCY, moneyDateKey, recordSpend, type Cat } from "./data/money";
import {
  formatLitres,
  healthStore,
  waterForToday,
  WATER_BOTTLE_ML,
} from "./data/health";
import { plansStore } from "./data/plans";

export type CaptureType =
  | "auto"
  | "task"
  | "event"
  | "habit"
  | "expense"
  | "note"
  | "health"
  | "reading"
  | "goal"
  | "mood";

export interface Plan {
  type: Exclude<CaptureType, "auto">;
  title: string;
  page: string;
  dest: string;
  detail?: string;
  tone: Tone;
  commit: () => string;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const SHORT_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const MOODS: [RegExp, number, string][] = [
  [/\b(awful|terrible|rough|bad|sad|down)\b/i, 1, "Rough"],
  [/\b(low|tired|meh|stressed)\b/i, 2, "Low"],
  [/\b(okay|ok|fine|alright)\b/i, 3, "Okay"],
  [/\b(good|happy|nice)\b/i, 4, "Good"],
  [/\b(great|amazing|fantastic|brilliant|wonderful)\b/i, 5, "Great"],
];

const EXPENSE_CATEGORIES: [RegExp, Cat][] = [
  [/\b(coffee|lunch|dinner|breakfast|food|groceries|cafe|snack|pizza|tea)\b/i, "food"],
  [/\b(taxi|uber|bus|train|fuel|petrol|parking|metro)\b/i, "transport"],
  [/\b(cinema|movie|concert|game|drinks|bar)\b/i, "fun"],
  [/\b(rent|cleaning|repair|plant|home)\b/i, "home"],
  [/\b(gym|pharmacy|doctor|dentist|vitamins|yoga)\b/i, "health"],
];

const HEALTH_WORDS = /\b(yoga|gym|run|running|workout|walk|swim|pilates|stretch|cycle|ride|dentist|doctor|gp|physio|therapy|checkup|check-up|vaccine)\b/i;
const TRIP_WORDS = /\b(flights?|trip|hotel|pack|packing|passport|visa|train seats)\b/i;
const COLLEGE_WORDS = /\b(deck|meeting|client|invoice|email|report|review|call with|standup|stand-up)\b/i;
const FAMILY_WORDS = /\b(mum|mom|dad|grandma|grandpa|family|kids?)\b/i;

const KIND_TONE: Record<Kind, Tone> = {
  me: "violet",
  Collage: "blue",
  health: "green",
  money: "sun",
  trip: "coral",
};

const KIND_LABEL: Record<Kind, string> = {
  me: "Personal",
  Collage: "Collage",
  health: "Health",
  money: "Money",
  trip: "Trip",
};

const KIND_TAG: Record<Kind, string> = {
  me: "Life",
  Collage: "Collage",
  health: "Health",
  money: "Money",
  trip: "Life",
};

const capitalize = (value: string) =>
  value ? value[0].toUpperCase() + value.slice(1) : value;

const cleanText = (value: string) =>
  capitalize(value.replace(/\s+/g, " ").replace(/^[\s,.:-]+|[\s,.:-]+$/g, "").trim());

const niceDate = (date: Date) =>
  date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

function guessKind(text: string): Kind {
  if (HEALTH_WORDS.test(text)) return "health";
  if (TRIP_WORDS.test(text)) return "trip";
  if (COLLEGE_WORDS.test(text)) return "Collage";
  if (/\b(pay|bill|bank|tax|budget)\b/i.test(text)) return "money";
  // Family is not a separate calendar kind in the current planner.
  if (FAMILY_WORDS.test(text)) return "me";
  return "me";
}

interface ParsedDate {
  date?: Date;
  dueBy?: boolean;
  weeklyDay?: number;
  rest: string;
}

function takeDate(text: string, now: Date): ParsedDate {
  const every = text.match(new RegExp(`\\bevery\\s+(${WEEKDAYS.join("|")}|${SHORT_DAYS.join("|")})\\b`, "i"));
  if (every) {
    const weekday = SHORT_DAYS.indexOf(every[1].slice(0, 3).toLowerCase());
    const date = new Date(now);
    date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7));
    return { date, weeklyDay: weekday, rest: text.replace(every[0], " ") };
  }

  const relative = text.match(/\b(today|tonight|tomorrow)\b/i);
  if (relative) {
    const date = new Date(now);
    if (/tomorrow/i.test(relative[1])) date.setDate(date.getDate() + 1);
    return { date, rest: text.replace(relative[0], " ") };
  }

  const weekdayMatch = text.match(new RegExp(`\\b(by|on|next|this)?\\s*(${WEEKDAYS.join("|")}|${SHORT_DAYS.join("|")})\\b`, "i"));
  if (weekdayMatch) {
    const weekday = SHORT_DAYS.indexOf(weekdayMatch[2].slice(0, 3).toLowerCase());
    const date = new Date(now);
    let daysAhead = (weekday - date.getDay() + 7) % 7;
    if (daysAhead === 0 && !/this/i.test(weekdayMatch[1] ?? "")) daysAhead = 7;
    date.setDate(date.getDate() + daysAhead);
    return {
      date,
      dueBy: /by/i.test(weekdayMatch[1] ?? ""),
      rest: text.replace(weekdayMatch[0], " "),
    };
  }

  const dayMatch = text.match(/\b(?:on|by)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*(?:am|pm|:|\.\s*pages|min|m\b|h\b))/i);
  if (dayMatch) {
    const day = Number(dayMatch[1]);
    if (day >= 1 && day <= 31) {
      const date = new Date(now.getFullYear(), now.getMonth(), day, 12);
      if (date < new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12)) {
        date.setMonth(date.getMonth() + 1);
      }
      return {
        date,
        dueBy: /^by/i.test(dayMatch[0]),
        rest: text.replace(dayMatch[0], " "),
      };
    }
  }

  return { rest: text };
}

interface ParsedTime {
  start?: number;
  end?: number;
  rest: string;
}

function takeTime(text: string): ParsedTime {
  const match = text.match(/\b(?:at|from)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?(?:\s*(?:-|–|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?)?\b/i);
  if (!match) return { rest: text };

  const explicitlyTimed = Boolean(match[2] || match[3] || /^\s*(?:at|from)\b/i.test(match[0]));
  if (!explicitlyTimed) return { rest: text };

  const toMinutes = (hourText: string, minuteText?: string, meridiem?: string) => {
    let hour = Number(hourText);
    const minute = Number(minuteText ?? 0);
    if (minute > 59 || hour > 23 || (meridiem && (hour < 1 || hour > 12))) return undefined;
    if (meridiem) {
      if (meridiem.toLowerCase() === "pm" && hour < 12) hour += 12;
      if (meridiem.toLowerCase() === "am" && hour === 12) hour = 0;
    } else if (!minuteText && hour >= 1 && hour <= 6) {
      // In this planner, an unqualified "at 6" is assumed to mean 18:00.
      hour += 12;
    }
    return hour * 60 + minute;
  };

  const start = toMinutes(match[1], match[2], match[3]);
  if (start == null) return { rest: text };
  const end = match[4] ? toMinutes(match[4], match[5], match[6] ?? match[3]) : undefined;
  return { start, end, rest: text.replace(match[0], " ") };
}

function amountFrom(text: string) {
  return text.match(/(?:[$€£₹]\s*(\d+(?:[.,]\d{1,2})?))|(?:(\d+(?:[.,]\d{1,2})?)\s*(?:dollars|bucks|usd|eur|gbp|inr|rs))/i)
    ?? (/^(spent|spend|paid)\b/i.test(text) ? text.match(/(\d+(?:[.,]\d{1,2})?)/) : null);
}

function makePlan(
  type: Plan["type"],
  title: string,
  page: string,
  dest: string,
  tone: Tone,
  commit: Plan["commit"],
  detail?: string,
): Plan {
  return { type, title, page, dest, tone, commit, ...(detail ? { detail } : {}) };
}

/** Parse a capture line into a preview and a write action for the matching planner store. */
export function route(raw: string, force: CaptureType = "auto", now = new Date()): Plan | null {
  const text = raw.trim();
  if (!text) return null;
  const todayKey = iso(now);
  const auto = force === "auto";

  const mood = MOODS.slice().reverse().find(([pattern]) => pattern.test(text));
  if (force === "mood" || (auto && /^(?:feeling|feel|i feel|mood)\b/i.test(text) && mood)) {
    const [, value, label] = mood ?? [/x/, 3, "Okay"];
    return makePlan(
      "mood",
      `Feeling ${label.toLowerCase()}`,
      "journal",
      "Journal · today's mood",
      "pink",
      () => {
        updateDay((state) => ({ ...state, mood: value }));
        return `Mood: ${label}`;
      },
      label,
    );
  }

  const amountMatch = amountFrom(text);
  if (force === "expense" || (auto && amountMatch)) {
    const amount = Number((amountMatch?.[1] ?? amountMatch?.[2] ?? "0").replace(",", "."));
    const label = cleanText(
      text
        .replace(amountMatch?.[0] ?? "", " ")
        .replace(/^(?:spent|spend|paid)\s*(?:on\s*)?/i, "")
        .replace(/\b(?:on|for)$/i, ""),
    ) || "Spend";
    const category = EXPENSE_CATEGORIES.find(([pattern]) => pattern.test(text))?.[1] ?? "shopping";
    return makePlan(
      "expense",
      label,
      "money",
      "Money · spent today",
      "sun",
      () => {
        if (!Number.isFinite(amount) || amount <= 0) return "Add an amount, like “Coffee ₹450”";
        recordSpend({
          id: uid(),
          label,
          amount,
          cat: category,
          at: fmt(now.getHours() * 60 + now.getMinutes()),
          date: moneyDateKey(now),
        });
        return `${CURRENCY}${amount} logged in Money`;
      },
      `${CURRENCY}${amount.toLocaleString("en-IN")} · ${category}`,
    );
  }

  const waterMatch = text.match(/\b(\d+(?:\.\d+)?)?\s*(bottles?|ml|l(?:it(?:er|re)s?)?|glasses?|cups?)\s*(?:of\s+)?water\b|\b(?:drank|drink)\s+water\b|^water$/i);
  if ((force === "health" || auto) && waterMatch) {
    const amount = Number(waterMatch[1] ?? 1);
    const unit = waterMatch[2]?.toLowerCase() ?? "bottle";
    const millilitres = unit === "ml"
      ? amount
      : /^(?:bottle|l)/.test(unit)
        ? amount * 1000
        : amount * 250;
    return makePlan(
      "health",
      `${formatLitres(millilitres)} L of water`,
      "health",
      "Health · water",
      "sky",
      () => {
        healthStore.update((state) => {
          const water = waterForToday(state.water, now);
          return {
            ...state,
            water: {
              ...water,
              ml: Math.min(water.goalMl + WATER_BOTTLE_ML, water.ml + millilitres),
              last: now.getHours() * 60 + now.getMinutes(),
            },
          };
        });
        return `${formatLitres(millilitres)} L logged in Health`;
      },
      "Updates the water total",
    );
  }

  if (force === "goal" || (auto && /^(?:goal[:\s]|i want to\b|save for\b|learn to\b|by next year\b)/i.test(text))) {
    const name = cleanText(text.replace(/^(?:goal[:\s]*|i want to\s*)/i, ""));
    if (!name) return null;
    return makePlan(
      "goal",
      name,
      "plans",
      "Plans · new goal",
      "green",
      () => {
        const tones: Tone[] = ["green", "violet", "sky", "coral", "sun", "pink", "blue"];
        plansStore.update((state) => ({
          ...state,
          goals: [
            ...state.goals,
            {
              id: uid(),
              name,
              short: name.split(" ").slice(0, 2).join(" "),
              tone: tones[state.goals.length % tones.length],
              why: "",
              milestones: [{ id: uid(), title: "First step", done: false }],
            },
          ],
        }));
        return "Goal added to Plans";
      },
      "Starts with a first step",
    );
  }

  if (force === "habit" || (auto && /^(?:habit[:\s]|every day\b|daily\b)/i.test(text))) {
    const name = cleanText(text.replace(/^(?:habit[:\s]*|every day\s*|daily\s*)/i, "").replace(/\b(?:every day|daily)\b/i, ""));
    if (!name) return null;
    return makePlan(
      "habit",
      name,
      "today",
      "Today · habits",
      "pink",
      () => {
        const icon = HEALTH_WORDS.test(name)
          ? "run"
          : /read|book/i.test(name)
            ? "book"
            : /sleep|bed/i.test(name)
              ? "moon"
              : /write|journal/i.test(name)
                ? "pen"
                : "leaf";
        updateDay((state) => ({
          ...state,
          habits: [
            ...state.habits,
            { id: uid(), name, icon, tone: "pink", goal: "Once a day", week: Array(7).fill(false), streak: 0 },
          ],
        }));
        return "Habit added to Today";
      },
      "Tracked across the week",
    );
  }

  if (force === "note" || (auto && /^(?:note|idea|remember that)\b[:\s]/i.test(text))) {
    const body = cleanText(text.replace(/^(?:note|idea|remember that)\b[:\s]*/i, ""));
    if (!body) return null;
    return makePlan(
      "note",
      body,
      "today",
      "Day notes",
      "ink",
      () => {
        updateDay((state) => ({
          ...state,
          notes: [...state.notes, { id: uid(), text: body, at: fmt(now.getHours() * 60 + now.getMinutes()) }],
        }));
        return "Note saved";
      },
      "Saved with the current time",
    );
  }

  const parsedDate = takeDate(text, now);
  const parsedTime = takeTime(parsedDate.rest);
  const title = cleanText(
    parsedTime.rest.replace(/\b(?:at|on|by|from)$/i, "").replace(/\s+(?:at|on|by)\s*$/i, ""),
  ) || "New item";
  const kind = guessKind(text);
  const date = parsedDate.date ?? now;
  const dateKey = iso(date);
  const hasTime = parsedTime.start != null;
  const isEvent = force === "event" || force === "health" || (auto && (hasTime || parsedDate.weeklyDay != null));

  if (isEvent) {
    const start = parsedTime.start;
    const end = start == null
      ? undefined
      : Math.max(parsedTime.end ?? start + 60, start + 15);
    const goesOnToday = dateKey === todayKey && parsedDate.weeklyDay == null && start != null;
    const eventKind: Kind = force === "health" ? "health" : kind;
    const weekday = parsedDate.weeklyDay == null ? "" : `every ${capitalize(WEEKDAYS[parsedDate.weeklyDay])}`;
    const dateLabel = weekday || (dateKey === todayKey ? "today" : niceDate(date));
    const destination = `${goesOnToday ? "Today · Your day" : "Calendar"} · ${dateLabel}${start == null ? " · all day" : ` · ${fmt(start)}`}`;

    return makePlan(
      eventKind === "health" && force !== "event" ? "health" : "event",
      title,
      goesOnToday ? "today" : "calendar",
      destination,
      KIND_TONE[eventKind],
      () => {
        if (goesOnToday) {
          updateDay((state) => ({
            ...state,
            blocks: [
              ...state.blocks,
              { id: uid(), title, start: start!, end: end!, tone: KIND_TONE[eventKind] },
            ].sort((a, b) => a.start - b.start),
          }));
          return `Added to Your day at ${fmt(start!)}`;
        }

        calendarStore.update((state) => ({
          ...state,
          events: [
            ...state.events,
            {
              id: uid(),
              title,
              date: dateKey,
              start,
              end,
              kind: eventKind,
              ...(parsedDate.weeklyDay != null ? { weekly: true } : {}),
            },
          ],
        }));
        return `Added to Calendar${start == null ? "" : ` at ${fmt(start)}`}`;
      },
      `${KIND_LABEL[eventKind]}${parsedDate.weeklyDay == null ? "" : " · repeats weekly"}`,
    );
  }

  // Date-only captures become planner tasks; future dated tasks use CalEvent.task.
  const isFutureTask = parsedDate.date != null && dateKey !== todayKey;
  return makePlan(
    force === "reading" ? "reading" : "task",
    title,
    isFutureTask ? "calendar" : "today",
    isFutureTask
      ? `Calendar · ${parsedDate.dueBy ? "due " : ""}${niceDate(date)}`
      : "Today · Today's list",
    KIND_TONE[kind],
    () => {
      if (isFutureTask) {
        calendarStore.update((state) => ({
          ...state,
          events: [...state.events, { id: uid(), title, date: dateKey, kind, task: true }],
        }));
        return `Task added to Calendar for ${niceDate(date)}`;
      }

      updateDay((state) => ({
        ...state,
        tasks: [
          ...state.tasks,
          { id: uid(), title, done: false, top: false, tag: KIND_TAG[kind], tone: KIND_TONE[kind] },
        ],
      }));
      return force === "reading" ? "Reading task added to Today" : "Task added to Today's list";
    },
    KIND_LABEL[kind] + (kind === "trip" && TRIP_WORDS.test(text) ? " · goes with your trip" : ""),
  );
}

export const EXAMPLES = [
  "1 bottle of water",
  
];
