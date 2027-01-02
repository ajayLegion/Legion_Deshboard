"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  Inbox,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { calendarStore, iso, KINDS, KIND_TONE, CLASS_DAYS, CLASS_TIME_SLOTS, type ClassSlot, type Kind } from "./data/calendar";
import { TONE, uid } from "./store";

type TaskItem = {
  id: string;
  title: string;
  date: string | null; // null = lives in "To schedule" tray
  kind: Kind;
  done: boolean;
  start?: number;
};

type DragPayload =
  | { source: "event"; id: string }
  | { source: "task"; id: string };

const TASKS_STORAGE_KEY = "dl-calendar-tasks-v1";

const WEEKDAYS = [
  { short: "M", label: "Mon" },
  { short: "T", label: "Tue" },
  { short: "W", label: "Wed" },
  { short: "T", label: "Thu" },
  { short: "F", label: "Fri" },
  { short: "S", label: "Sat" },
  { short: "S", label: "Sun" },
];

const TIME_SLOTS = Array.from({ length: 35 }, (_, i) => {
  const value = 6 * 60 + i * 30;
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
});

const startOfWeek = (date: Date) => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};

const addDays = (date: Date, n: number) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};

const parseIso = (dateStr: string) => new Date(`${dateStr}T12:00:00`);

const timeValue = (value: string) => {
  if (!value) return undefined;
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};

const timeLabel = (value?: number) =>
  value == null
    ? "All day"
    : `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

const loadTasks = (): TaskItem[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TASKS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TaskItem[]) : [];
  } catch {
    return [];
  }
};

export default function CalendarPage({ now }: { now: Date }) {
  const state = calendarStore.use() ?? calendarStore.get();
  const today = iso(now);
  const inputRef = useRef<HTMLInputElement>(null);

  const [cursor, setCursor] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), now.getDate())
  );
  const [selected, setSelected] = useState(today);
  const [mode, setMode] = useState<"month" | "week">("month");
  const [visible, setVisible] = useState<Kind[]>(() => KINDS.map((k) => k.id));
  const [tasks, setTasks] = useState<TaskItem[]>(loadTasks);
  const [entryType, setEntryType] = useState<"event" | "task">("event");
  const [addToSchedule, setAddToSchedule] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Kind>("Collage");
  const [time, setTime] = useState("");
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [classDay, setClassDay] = useState(0);
  const [classSlotIndex, setClassSlotIndex] = useState(0);
  const [classTitle, setClassTitle] = useState("");
  const [classWhere, setClassWhere] = useState("");
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const classTitleRef = useRef<HTMLInputElement>(null);
  const lastSavedTasks = useRef<string | null>(null);

  const classSlots = state.classes ?? [];

  useEffect(() => {
    try {
      const serialized = JSON.stringify(tasks);
      window.localStorage.setItem(TASKS_STORAGE_KEY, serialized);
      if (lastSavedTasks.current !== null && lastSavedTasks.current !== serialized) {
        window.dispatchEvent(new Event("planner-local-change"));
      }
      lastSavedTasks.current = serialized;
    } catch {
      // ignore storage quota errors
    }
  }, [tasks]);

  // Press "N" anywhere outside inputs to focus the add form
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const dates = useMemo(() => {
    if (mode === "week") {
      return Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i));
    }
    const first = startOfWeek(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
    return Array.from({ length: 42 }, (_, i) => addDays(first, i));
  }, [cursor, mode]);

  const eventsOn = (date: string, filterKinds = true) =>
    state.events
      .filter((event) => {
        if (filterKinds && !visible.includes(event.kind)) return false;
        return (
          event.date === date ||
          (event.weekly &&
            parseIso(event.date).getDay() === parseIso(date).getDay() &&
            event.date <= date)
        );
      })
      .sort((a, b) => (a.start ?? -1) - (b.start ?? -1));

  const tasksOn = (date: string, filterKinds = true) =>
    tasks.filter(
      (task) => task.date === date && (!filterKinds || visible.includes(task.kind))
    );

  const unscheduledTasks = useMemo(
    () => tasks.filter((t) => t.date === null && !t.done),
    [tasks]
  );

  const inScopeDates = useMemo(
    () =>
      mode === "week"
        ? dates
        : dates.filter(
          (d) =>
            d.getFullYear() === cursor.getFullYear() &&
            d.getMonth() === cursor.getMonth()
        ),
    [cursor, dates, mode]
  );

  // Per-kind counts for the filter bar
  const kindCounts = useMemo(() => {
    const counts = Object.fromEntries(KINDS.map((k) => [k.id, 0])) as Record<Kind, number>;
    for (const d of inScopeDates) {
      const key = iso(d);
      for (const ev of eventsOn(key, false)) counts[ev.kind] = (counts[ev.kind] ?? 0) + 1;
      for (const t of tasksOn(key, false)) counts[t.kind] = (counts[t.kind] ?? 0) + 1;
    }
    return counts;
  }, [inScopeDates, state.events, tasks]);

  // Selected day breakdown
  const selectedEvents = eventsOn(selected);
  const selectedTasks = tasksOn(selected);
  const selectedTotal = selectedEvents.length + selectedTasks.length;
  const selectedBookedHours = useMemo(() => {
    const mins = selectedEvents.reduce(
      (sum, ev) => sum + (ev.start != null && ev.end != null ? Math.max(0, ev.end - ev.start) : 0),
      0
    );
    return Math.round((mins / 60) * 10) / 10;
  }, [selectedEvents]);
  const selectedTasksLeft = selectedTasks.filter((t) => !t.done).length;

  // Next 8 upcoming items after today (up to 60 days ahead)
  const upcoming = useMemo(() => {
    const items: Array<{
      id: string;
      date: string;
      diffDays: number;
      title: string;
      kind: Kind;
      start?: number;
      meta: string;
    }> = [];
    for (let i = 1; i <= 60 && items.length < 8; i++) {
      const d = addDays(now, i);
      const key = iso(d);
      for (const t of tasksOn(key)) {
        if (t.done) continue;
        items.push({
          id: `task-${t.id}-${key}`,
          date: key,
          diffDays: i,
          title: t.title,
          kind: t.kind,
          start: t.start,
          meta: `${timeLabel(t.start)} · Task`,
        });
        if (items.length >= 8) break;
      }
      if (items.length >= 8) break;
      for (const ev of eventsOn(key)) {
        items.push({
          id: `ev-${ev.id}-${key}`,
          date: key,
          diffDays: i,
          title: ev.title,
          kind: ev.kind,
          start: ev.start,
          meta: `${timeLabel(ev.start)} · ${ev.weekly ? "Every week" : "Your event"}`,
        });
        if (items.length >= 8) break;
      }
    }
    return items;
  }, [now, state.events, tasks, visible]);

  // Month/Week at a glance stats
  const glance = useMemo(() => {
    let total = 0;
    let busiestDay: number | null = null;
    let busiestCount = 0;
    let freeEves = 0;

    for (const d of inScopeDates) {
      const key = iso(d);
      const evs = eventsOn(key);
      const tks = tasksOn(key);
      const count = evs.length + tks.length;
      total += count;
      if (count > busiestCount) {
        busiestCount = count;
        busiestDay = d.getDate();
      }
      const hasEvening = evs.some((ev) => ev.start != null && ev.start >= 18 * 60);
      if (!hasEvening) freeEves += 1;
    }

    return { total, busiestDay, busiestCount, freeEves };
  }, [inScopeDates, state.events, tasks, visible]);

  // Weekly review data (current week of cursor)
  const weeklySummary = useMemo(() => {
    const start = startOfWeek(cursor);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const totalEvents = days.reduce((n, d) => n + eventsOn(iso(d)).length, 0);
    const allTasks = days.flatMap((d) => tasksOn(iso(d)));
    const doneTasks = allTasks.filter((t) => t.done).length;
    return {
      range: `${days[0].toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${days[6].toLocaleDateString(undefined, { month: "short", day: "numeric" })}`,
      totalEvents,
      totalTasks: allTasks.length,
      doneTasks,
    };
  }, [cursor, state.events, tasks, visible]);

  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const monthOnlyLabel = cursor.toLocaleDateString(undefined, { month: "long" });
  const selectedDateObj = parseIso(selected);
  const selectedLongLabel = selectedDateObj.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const selectedDayMonth = selectedDateObj.toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
  });

  function move(amount: number) {
    const d = new Date(cursor);
    if (mode === "month") d.setMonth(d.getMonth() + amount, 1);
    else d.setDate(d.getDate() + amount * 7);
    setCursor(d);
  }

  function focusAddForDate(dateKey: string) {
    setSelected(dateKey);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const start = timeValue(time);

    if (entryType === "task") {
      setTasks((prev) => [
        ...prev,
        {
          id: uid(),
          title: clean,
          date: addToSchedule ? null : selected,
          kind,
          done: false,
          start,
        },
      ]);
    } else {
      calendarStore.update((s) => ({
        ...s,
        events: [
          ...s.events,
          {
            id: uid(),
            title: clean,
            date: selected,
            kind,
            ...(start == null ? {} : { start, end: start + 60 }),
          },
        ],
      }));
    }
    setTitle("");
    setTime("");
    setAddToSchedule(false);
  }

  function startClassAt(day: number, slotIndex: number) {
    setClassDay(day);
    setClassSlotIndex(slotIndex);
    setEditingClassId(null);
    setClassTitle("");
    setClassWhere("");
    requestAnimationFrame(() => classTitleRef.current?.focus());
  }

  function editClass(item: ClassSlot) {
    const slotIndex = CLASS_TIME_SLOTS.findIndex((slot) => slot.start === item.start);
    setClassDay(item.day);
    setClassSlotIndex(Math.max(0, slotIndex));
    setEditingClassId(item.id);
    setClassTitle(item.title);
    setClassWhere(item.where ?? "");
    requestAnimationFrame(() => classTitleRef.current?.focus());
  }

  function saveClass(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = classTitle.trim();
    const slot = CLASS_TIME_SLOTS[classSlotIndex];
    if (!cleanTitle || !slot || slot.label) return;
    const nextClass: ClassSlot = {
      id: editingClassId ?? uid(),
      title: cleanTitle,
      day: classDay,
      start: slot.start,
      end: slot.end,
      ...(classWhere.trim() ? { where: classWhere.trim() } : {}),
    };
    calendarStore.update((current) => ({
      ...current,
      classes: editingClassId
        ? (current.classes ?? []).map((item) => item.id === editingClassId ? nextClass : item)
        : [...(current.classes ?? []), nextClass],
    }));
    setEditingClassId(null);
    setClassTitle("");
    setClassWhere("");
  }

  function removeClass(id: string) {
    calendarStore.update((current) => ({
      ...current,
      classes: (current.classes ?? []).filter((item) => item.id !== id),
    }));
    if (editingClassId === id) {
      setEditingClassId(null);
      setClassTitle("");
      setClassWhere("");
    }
  }

  function toggleTask(id: string) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  }

  function deleteTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  function deleteEvent(id: string) {
    calendarStore.update((s) => ({
      ...s,
      events: s.events.filter((x) => x.id !== id),
    }));
  }

  function scheduleTaskToDate(id: string, dateKey: string) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, date: dateKey } : t)));
  }

  function onDragStartItem(e: React.DragEvent, payload: DragPayload) {
    e.dataTransfer.setData("text/plain", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
  }

  function onDropOnDay(e: React.DragEvent, targetDate: string) {
    e.preventDefault();
    setDragOverDate(null);
    const raw = e.dataTransfer.getData("text/plain");
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as DragPayload;
      if (payload.source === "event") {
        calendarStore.update((s) => ({
          ...s,
          events: s.events.map((ev) =>
            ev.id === payload.id ? { ...ev, date: targetDate } : ev
          ),
        }));
      } else if (payload.source === "task") {
        scheduleTaskToDate(payload.id, targetDate);
      }
    } catch {
      // ignore invalid drag payload
    }
  }

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 pt-2 sm:pt-4">
        <div className="min-w-0">
          <p className="dl-eyebrow">Calendar</p>
          <h1 className="dl-display mt-1 text-[40px] leading-[1.02] sm:text-[52px]">
            Every date, one place.
          </h1>
          <p className="mt-2 max-w-[560px] text-[14.5px] text-[var(--dl-ink-2)]">
            Your events, tasks, today&apos;s plan, trips, birthdays and bills on one calendar. Drag
            things between days, or click anywhere to add.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="grid grid-cols-2 gap-1 rounded-full border bg-white p-1"
            role="radiogroup"
            aria-label="View"
            style={{ borderColor: "var(--dl-line)" }}
          >
            {(["month", "week"] as const).map((v) => {
              const active = mode === v;
              return (
                <button
                  key={v}
                  role="radio"
                  aria-checked={active}
                  onClick={() => setMode(v)}
                  className="relative h-8 rounded-full px-4 text-[12.5px] font-semibold capitalize"
                  style={{ color: active ? "rgb(255, 255, 255)" : "var(--dl-ink-2)" }}
                >
                  {active && (
                    <span className="absolute inset-0 rounded-full bg-[var(--dl-solid)]" />
                  )}
                  <span className="relative">{v}</span>
                </button>
              );
            })}
          </div>

          <button
            className="dl-btn dl-btn-ghost h-10 bg-white"
            onClick={() => {
              setCursor(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
              setSelected(today);
            }}
          >
            Today
          </button>

          <button
            className="dl-btn dl-btn-primary h-10"
            onClick={() => setReviewOpen((o) => !o)}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Weekly review</span>
            <span className="sm:hidden">Review</span>
          </button>
        </div>
      </div>

      {/* Weekly Review Drawer */}
      {reviewOpen && (
        <div className="dl-card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--dl-ink-3)] uppercase">
              Weekly review · {weeklySummary.range}
            </p>
            <p className="mt-1 text-[14px] text-[var(--dl-ink)]">
              {weeklySummary.totalEvents} event{weeklySummary.totalEvents === 1 ? "" : "s"} scheduled
              {" · "}
              {weeklySummary.doneTasks}/{weeklySummary.totalTasks} tasks completed
            </p>
          </div>
          <button
            className="flex h-8 w-8 items-center justify-center rounded-full border hover:bg-[var(--dl-surface-2)]"
            style={{ borderColor: "var(--dl-line)" }}
            onClick={() => setReviewOpen(false)}
            aria-label="Close weekly review"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="space-y-5">
        {/* Calendar Card */}
        <div className="dl-card flex h-full min-w-0 flex-col p-5 sm:p-6">
          {/* Toolbar: Navigation + Kind filters */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                className="flex h-9 w-9 items-center justify-center rounded-full border hover:bg-[var(--dl-surface-2)]"
                aria-label={`Previous ${mode}`}
                style={{ borderColor: "var(--dl-line)" }}
                onClick={() => move(-1)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                className="flex h-9 w-9 items-center justify-center rounded-full border hover:bg-[var(--dl-surface-2)]"
                aria-label={`Next ${mode}`}
                style={{ borderColor: "var(--dl-line)" }}
                onClick={() => move(1)}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <h2 className="dl-display ml-1 text-[26px] leading-none">
                {mode === "week"
                  ? `Week of ${startOfWeek(cursor).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}`
                  : monthLabel}
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5" aria-label="Show or hide kinds">
              {KINDS.map((item) => {
                const on = visible.includes(item.id);
                return (
                  <button
                    key={item.id}
                    aria-pressed={on}
                    onClick={() =>
                      setVisible((v) =>
                        on ? v.filter((x) => x !== item.id) : [...v, item.id]
                      )
                    }
                    className="flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-semibold transition-colors"
                    style={{
                      borderColor: on ? "transparent" : "var(--dl-line)",
                      background: on ? TONE[item.tone].soft : "transparent",
                      color: on ? TONE[item.tone].ink : "var(--dl-ink-3)",
                    }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: TONE[item.tone].ink }}
                    />
                    {item.label}
                    <span className="opacity-60">{kindCounts[item.id] ?? 0}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* To schedule tray */}
          <div
            className="mb-4 rounded-2xl border border-dashed p-3"
            style={{ borderColor: "var(--dl-line-2)", background: "var(--dl-surface-2)" }}
          >
            <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--dl-ink-3)]">
              <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
              To schedule · drag onto a day, or tap to add to {selectedLongLabel}
            </p>
            {unscheduledTasks.length > 0 ? (
              <div className="dl-scroll dl-hscroll -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
                {unscheduledTasks.map((item) => (
                  <button
                    key={item.id}
                    draggable
                    onDragStart={(e) =>
                      onDragStartItem(e, { source: "task", id: item.id })
                    }
                    onClick={() => scheduleTaskToDate(item.id, selected)}
                    className="flex h-9 shrink-0 cursor-grab items-center gap-1.5 rounded-xl border bg-white pr-3 pl-1.5 text-[12.5px] font-medium active:cursor-grabbing"
                    style={{ borderColor: "var(--dl-line)" }}
                  >
                    <GripVertical
                      className="h-3.5 w-3.5 text-[var(--dl-ink-3)]"
                      aria-hidden="true"
                    />
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: TONE[KIND_TONE[item.kind]].ink }}
                    />
                    <span className="max-w-[180px] truncate">{item.title}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--dl-ink-3)]">
                No unscheduled tasks yet.
              </p>
            )}
          </div>

          {/* Grid */}
          <div>
            <div className="grid grid-cols-7 gap-1.5 pb-2">
              {WEEKDAYS.map((d) => (
                <p
                  key={d.label}
                  className="text-center text-[11px] font-semibold tracking-wider text-[var(--dl-ink-3)] uppercase"
                >
                  <span className="sm:hidden">{d.short}</span>
                  <span className="hidden sm:inline">{d.label}</span>
                </p>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {dates.map((date) => {
                const key = iso(date);
                const dayEvents = eventsOn(key);
                const dayTasks = tasksOn(key);
                const combined = [
                  ...dayTasks.map((t) => ({
                    id: t.id,
                    title: t.title,
                    kind: t.kind,
                    start: t.start,
                    isTask: true as const,
                    done: t.done,
                  })),
                  ...dayEvents.map((ev) => ({
                    id: ev.id,
                    title: ev.title,
                    kind: ev.kind,
                    start: ev.start,
                    isTask: false as const,
                    done: false,
                  })),
                ];

                const inMonth = date.getMonth() === cursor.getMonth();
                const isToday = key === today;
                const chosen = key === selected;
                const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                const isDragOver = dragOverDate === key;
                const dayAriaLabel = `${date.toLocaleDateString(undefined, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}, ${combined.length} ${combined.length === 1 ? "item" : "items"}`;

                return (
                  <div
                    key={key}
                    role="button"
                    tabIndex={0}
                    aria-pressed={chosen}
                    aria-label={dayAriaLabel}
                    onClick={() => {
                      setSelected(key);
                      if (mode === "month" && !inMonth) setCursor(new Date(date));
                    }}
                    onDoubleClick={() => focusAddForDate(key)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected(key);
                        if (mode === "month" && !inMonth) setCursor(new Date(date));
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverDate !== key) setDragOverDate(key);
                    }}
                    onDragLeave={() => {
                      if (dragOverDate === key) setDragOverDate(null);
                    }}
                    onDrop={(e) => onDropOnDay(e, key)}
                    className="group relative flex min-h-[58px] cursor-pointer flex-col rounded-[14px] border p-1.5 text-left transition-all sm:min-h-[108px] sm:p-2"
                    style={{
                      borderColor:
                        chosen || isDragOver ? "var(--dl-primary)" : "var(--dl-line)",
                      borderStyle: isDragOver ? "dashed" : "solid",
                      boxShadow: chosen ? "0 0 0 3px var(--dl-primary-soft)" : undefined,
                      background:
                        isWeekend && inMonth
                          ? "var(--dl-surface-2)"
                          : "var(--dl-surface)",
                      opacity: mode === "month" && !inMonth ? 0.45 : 1,
                    }}
                  >
                    <span className="flex items-center justify-between">
                      <span
                        className="flex h-6 w-6 items-center justify-center self-center rounded-full text-[12.5px] font-semibold max-sm:mx-auto"
                        style={
                          isToday
                            ? { background: "var(--dl-primary)", color: "rgb(255, 255, 255)" }
                            : { color: "var(--dl-ink)" }
                        }
                      >
                        {date.getDate()}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add to ${date.toLocaleDateString(undefined, {
                          weekday: "long",
                          day: "numeric",
                          month: "long",
                        })}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          focusAddForDate(key);
                        }}
                        className="hidden h-6 w-6 items-center justify-center rounded-full text-[var(--dl-primary)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--dl-primary-soft)] focus:opacity-100 sm:flex"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>

                    {/* Mobile dots */}
                    <span className="mt-1 flex flex-wrap justify-center gap-[3px] sm:hidden">
                      {combined.slice(0, 4).map((item) => (
                        <span
                          key={`${item.isTask ? "t" : "e"}-${item.id}`}
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: TONE[KIND_TONE[item.kind]].ink }}
                        />
                      ))}
                    </span>

                    {/* Desktop pills */}
                    <span className="mt-1 hidden min-w-0 flex-col gap-[3px] sm:flex">
                      {combined.slice(0, 3).map((item) => {
                        const tone = TONE[KIND_TONE[item.kind]];
                        return (
                          <span
                            key={`${item.isTask ? "t" : "e"}-${item.id}`}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              onDragStartItem(e, {
                                source: item.isTask ? "task" : "event",
                                id: item.id,
                              });
                            }}
                            title={`${item.title} · drag to another day`}
                            className="flex min-w-0 cursor-grab items-center gap-1 rounded-[6px] px-1.5 py-[2px] text-[11px] leading-tight hover:brightness-95 active:cursor-grabbing"
                            style={{
                              background: tone.soft,
                              color: tone.ink,
                              opacity: item.done ? 0.55 : 1,
                            }}
                          >
                            {item.isTask && (
                              <button
                                type="button"
                                aria-label={item.done ? "Mark not done" : "Mark done"}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleTask(item.id);
                                }}
                                className="flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border"
                                style={{
                                  borderColor: tone.ink,
                                  background: item.done ? tone.ink : "var(--dl-surface)",
                                  color: "#fff",
                                }}
                              >
                                {item.done && <Check className="h-2 w-2" strokeWidth={3} />}
                              </button>
                            )}
                            <span
                              className={`truncate font-semibold ${item.done ? "line-through" : ""
                                }`}
                            >
                              {item.start != null ? `${timeLabel(item.start)} ` : ""}
                              {item.title}
                            </span>
                          </span>
                        );
                      })}
                      {combined.length > 3 && (
                        <span className="px-1.5 text-[10.5px] font-semibold text-[var(--dl-ink-3)]">
                          +{combined.length - 3} more
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="mt-3 text-[12px] text-[var(--dl-ink-3)]">
            Drag your events to another day · double-click a day, or its +, to add
          </p>
        </div>

        {/* Bottom 2-column section */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          {/* Left: Selected Day Detail */}
          <div className="dl-card flex h-full min-w-0 flex-col p-5 sm:p-6">
            <div className="mb-5 flex items-start gap-3">
              <span
                className="dl-wiggle flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                style={{ background: "var(--dl-soft-blue)", color: "var(--dl-tone-blue)" }}
              >
                <CalendarDays className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="dl-display truncate text-[22px] leading-[1.1] text-[var(--dl-ink)]">
                  {selected === today
                    ? "Today"
                    : selectedDateObj.toLocaleDateString(undefined, { weekday: "long" })}
                </h3>
                <p className="mt-0.5 truncate text-[13px] text-[var(--dl-ink-2)]">
                  {selectedDayMonth} · {selectedTotal}{" "}
                  {selectedTotal === 1 ? "thing" : "things"}
                  {selectedBookedHours > 0 ? ` · ${selectedBookedHours}h booked` : ""}
                </p>
              </div>
            </div>

            {/* Schedule */}
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--dl-ink-3)] uppercase">
                Schedule
              </p>
              <span className="text-[11.5px] text-[var(--dl-ink-3)]">
                {selectedEvents.length}
              </span>
            </div>

            {selectedEvents.length > 0 ? (
              <div className="divide-y divide-[var(--dl-line)]">
                {selectedEvents.map((event) => {
                  const tone = TONE[KIND_TONE[event.kind]];
                  const kindLabel = KINDS.find((k) => k.id === event.kind)?.label ?? event.kind;
                  return (
                    <div key={event.id} className="group flex items-start gap-3 py-2.5">
                      <span className="w-[46px] shrink-0 pt-0.5 text-[12px] font-semibold text-[var(--dl-ink-2)] tabular-nums">
                        {timeLabel(event.start)}
                      </span>
                      <span
                        className="mt-0.5 h-9 w-[3px] shrink-0 rounded-full"
                        style={{ background: tone.ink }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="block truncate text-[14px] font-medium">
                            {event.title}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 truncate text-[12px] text-[var(--dl-ink-3)]">
                          {kindLabel}
                          {event.weekly ? " · Every week" : ""}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteEvent(event.id)}
                        aria-label={`Delete ${event.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--dl-ink-3)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--dl-surface-2)] hover:text-[var(--dl-tone-coral)] focus:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-[var(--dl-surface-2)] px-3.5 py-3 text-[12.5px] text-[var(--dl-ink-3)]">
                No events scheduled for this day.
              </p>
            )}

            {/* To do */}
            <div className="mt-5 mb-2 flex items-center justify-between">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--dl-ink-3)] uppercase">
                To do
              </p>
              <span className="text-[11.5px] text-[var(--dl-ink-3)]">
                {selectedTasksLeft} left
              </span>
            </div>

            {selectedTasks.length > 0 ? (
              <div className="divide-y divide-[var(--dl-line)]">
                {selectedTasks.map((task) => {
                  const tone = TONE[KIND_TONE[task.kind]];
                  const kindLabel = KINDS.find((k) => k.id === task.kind)?.label ?? task.kind;
                  return (
                    <div key={task.id} className="group flex items-start gap-3 py-2.5">
                      <span
                        className="mt-0.5 h-9 w-[3px] shrink-0 rounded-full"
                        style={{ background: tone.ink }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <button
                            type="button"
                            className="dl-check !h-[18px] !w-[18px] shrink-0"
                            data-on={String(task.done)}
                            aria-label={task.done ? "Mark not done" : "Mark done"}
                            onClick={() => toggleTask(task.id)}
                          >
                            {task.done && <Check className="h-3 w-3" strokeWidth={3} />}
                          </button>
                          <span
                            className={`block truncate text-[14px] font-medium ${task.done ? "text-[var(--dl-ink-3)] line-through" : ""
                              }`}
                          >
                            {task.title}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 truncate text-[12px] text-[var(--dl-ink-3)]">
                          {kindLabel}
                          {task.start != null ? ` · ${timeLabel(task.start)}` : ""}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        aria-label={`Delete ${task.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--dl-ink-3)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--dl-surface-2)] hover:text-[var(--dl-tone-coral)] focus:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-[var(--dl-surface-2)] px-3.5 py-3 text-[12.5px] text-[var(--dl-ink-3)]">
                No tasks for this day.
              </p>
            )}
          </div>

          {/* Right Column */}
          <div className="flex min-w-0 flex-col gap-5">
            {/* Add Card */}
            <div className="dl-card flex !h-auto min-w-0 flex-col p-5 sm:p-6">
              <div className="mb-5 flex items-start gap-3">
                <span
                  className="dl-wiggle flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                  style={{
                    background: "var(--dl-soft-violet)",
                    color: "var(--dl-tone-violet)",
                  }}
                >
                  <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="dl-display truncate text-[22px] leading-[1.1] text-[var(--dl-ink)]">
                    Add to {selected === today ? "today" : selectedDayMonth}
                  </h3>
                  <p className="mt-0.5 truncate text-[13px] text-[var(--dl-ink-2)]">
                    Pick a day above · press N to add from anywhere
                  </p>
                </div>
              </div>

              <form onSubmit={handleAdd} className="grid grid-cols-[minmax(0,1fr)_110px] gap-2">
                <div className="col-span-2 grid grid-cols-2 gap-1 rounded-full bg-[var(--dl-surface-2)] p-1">
                  {(["event", "task"] as const).map((t) => {
                    const active = entryType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setEntryType(t);
                          if (t === "event") setAddToSchedule(false);
                        }}
                        className="relative h-7 rounded-full text-[12px] font-semibold capitalize"
                        style={{ color: active ? "var(--dl-ink)" : "var(--dl-ink-3)" }}
                      >
                        {active && (
                          <span className="absolute inset-0 rounded-full bg-white shadow-sm" />
                        )}
                        <span className="relative">{t}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  ref={inputRef}
                  className="dl-input col-span-2 h-10"
                  placeholder={`Add to ${selected === today ? "today" : selectedDayMonth}…`}
                  aria-label={entryType === "task" ? "Task title" : "Event title"}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />

                <span className="relative inline-flex w-full">
                  <select
                    aria-label="Kind"
                    className="dl-input dl-select h-9 w-full"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as Kind)}
                  >
                    {KINDS.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--dl-ink-3)]"
                    aria-hidden="true"
                  />
                </span>

                <span className="relative inline-flex w-full">
                  <select
                    aria-label="Start time"
                    className="dl-input dl-select h-9 w-full"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  >
                    <option value="">All day</option>
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--dl-ink-3)]"
                    aria-hidden="true"
                  />
                </span>

                {entryType === "task" && (
                  <label className="col-span-2 flex cursor-pointer items-center gap-2 text-[12px] font-medium text-[var(--dl-ink-2)]">
                    <input
                      type="checkbox"
                      checked={addToSchedule}
                      onChange={(e) => setAddToSchedule(e.target.checked)}
                      className="h-4 w-4 accent-[var(--dl-primary)]"
                    />
                    Add to “To schedule” without a date
                  </label>
                )}

                <button
                  type="submit"
                  className="dl-btn dl-btn-primary col-span-2 h-10"
                  disabled={!title.trim()}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />{" "}
                  {entryType === "task" ? "Add task" : "Add event"}
                </button>
              </form>
            </div>

            {/* Coming up + Month at a glance */}
            <div className="dl-card flex !h-auto min-w-0 flex-1 flex-col p-5 sm:p-6">
              <div className="mb-5 flex items-start gap-3">
                <span
                  className="dl-wiggle flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                  style={{
                    background: "var(--dl-soft-coral)",
                    color: "var(--dl-tone-coral)",
                  }}
                >
                  <Clock className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="dl-display truncate text-[22px] leading-[1.1] text-[var(--dl-ink)]">
                    Coming up
                  </h3>
                  <p className="mt-0.5 truncate text-[13px] text-[var(--dl-ink-2)]">
                    The next eight, from every page
                  </p>
                </div>
              </div>

              {upcoming.length > 0 ? (
                <div className="divide-y divide-[var(--dl-line)]">
                  {upcoming.map((item) => {
                    const d = parseIso(item.date);
                    const tone = TONE[KIND_TONE[item.kind]];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSelected(item.date);
                          setCursor(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
                        }}
                        className="flex w-full items-center gap-3 py-2.5 text-left hover:opacity-80"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl"
                          style={{ background: tone.soft, color: tone.ink }}
                        >
                          <span className="text-[9.5px] font-bold uppercase">
                            {d.toLocaleDateString(undefined, { month: "short" })}
                          </span>
                          <span className="text-[15px] leading-none font-bold">
                            {d.getDate()}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium">
                            {item.title}
                          </span>
                          <span className="block truncate text-[12px] text-[var(--dl-ink-3)]">
                            {item.meta}
                          </span>
                        </span>
                        <span className="dl-chip dl-chip-grey shrink-0">
                          {item.diffDays === 1 ? "Tomorrow" : `${item.diffDays}d`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl bg-[var(--dl-surface-2)] px-3.5 py-3 text-[12.5px] text-[var(--dl-ink-3)]">
                  Nothing upcoming yet.
                </p>
              )}

              {/* At a glance */}
              <div className="mt-5 mb-2 flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--dl-ink-3)] uppercase">
                  {monthOnlyLabel} at a glance
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-[var(--dl-surface-2)] p-3.5">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--dl-ink-3)]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: "var(--dl-tone-blue)" }}
                    />
                    Events
                  </p>
                  <p className="dl-display mt-1 text-[26px] leading-none text-[var(--dl-ink)] tabular-nums">
                    {glance.total}
                  </p>
                </div>

                <div className="rounded-2xl bg-[var(--dl-surface-2)] p-3.5">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--dl-ink-3)]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: "var(--dl-tone-coral)" }}
                    />
                    Busiest
                  </p>
                  <p className="dl-display mt-1 text-[26px] leading-none text-[var(--dl-ink)] tabular-nums">
                    {glance.busiestDay ?? "—"}
                  </p>
                  <p className="mt-1 truncate text-[11.5px] text-[var(--dl-ink-3)]">
                    {glance.busiestCount} {glance.busiestCount === 1 ? "thing" : "things"}
                  </p>
                </div>

                <div className="rounded-2xl bg-[var(--dl-surface-2)] p-3.5">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--dl-ink-3)]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ background: "var(--dl-tone-green)" }}
                    />
                    Free eves
                  </p>
                  <p className="dl-display mt-1 text-[26px] leading-none text-[var(--dl-ink)] tabular-nums">
                    {glance.freeEves}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <section className="dl-card min-w-0 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="dl-eyebrow">Weekly schedule · Section A</p>
            <h2 className="dl-display mt-1 text-[26px]">6th Semester timetable</h2>
            <p className="mt-1 text-xs text-[var(--dl-ink-3)]">Add classes to the weekday slots. Your day will show attendance controls for each scheduled class.</p>
          </div>
          <span className="rounded-full bg-[var(--dl-surface-2)] px-3 py-1.5 text-[11px] font-semibold text-[var(--dl-ink-2)]">{classSlots.length} class{classSlots.length === 1 ? "" : "es"} added</span>
        </div>

        <form onSubmit={saveClass} className="mb-4 grid gap-2 rounded-2xl bg-[var(--dl-surface-2)] p-3 sm:grid-cols-[110px_145px_minmax(140px,1fr)_minmax(130px,.8fr)_auto]">
          <label className="sr-only" htmlFor="class-day">Class day</label>
          <select id="class-day" className="dl-input dl-select h-10" value={classDay} onChange={(event) => setClassDay(Number(event.target.value))}>
            {CLASS_DAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}
          </select>
          <label className="sr-only" htmlFor="class-time">Class time</label>
          <select id="class-time" className="dl-input dl-select h-10" value={classSlotIndex} onChange={(event) => setClassSlotIndex(Number(event.target.value))}>
            {CLASS_TIME_SLOTS.map((slot, index) => !slot.label && <option key={slot.start} value={index}>{timeLabel(slot.start)}–{timeLabel(slot.end)}</option>)}
          </select>
          <label className="sr-only" htmlFor="class-title">Subject or class name</label>
          <input ref={classTitleRef} id="class-title" className="dl-input h-10" placeholder="Subject or class name" value={classTitle} onChange={(event) => setClassTitle(event.target.value)} maxLength={60} />
          <label className="sr-only" htmlFor="class-location">Room or location</label>
          <input id="class-location" className="dl-input h-10" placeholder="Room (optional)" value={classWhere} onChange={(event) => setClassWhere(event.target.value)} maxLength={60} />
          <div className="flex gap-2">
            <button type="submit" disabled={!classTitle.trim()} className="dl-btn dl-btn-primary h-10 flex-1 px-3 text-xs disabled:opacity-40">
              {editingClassId ? <><Check className="h-3.5 w-3.5" /> Save</> : <><Plus className="h-3.5 w-3.5" /> Add</>}
            </button>
            {editingClassId && <button type="button" onClick={() => { setEditingClassId(null); setClassTitle(""); setClassWhere(""); }} className="dl-btn dl-btn-ghost h-10 px-3 text-xs">Cancel</button>}
          </div>
        </form>

        <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: "var(--dl-line)" }}>
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="bg-[var(--dl-surface-2)]">
                <th className="w-[120px] border-b px-3 py-2.5 text-[10px] font-bold tracking-wide text-[var(--dl-ink-3)]" style={{ borderColor: "var(--dl-line)" }}>TIME</th>
                {CLASS_DAYS.map((day) => <th key={day} className="border-b px-3 py-2.5 text-[10px] font-bold tracking-wide text-[var(--dl-ink-3)]" style={{ borderColor: "var(--dl-line)" }}>{day.toUpperCase()}</th>)}
              </tr>
            </thead>
            <tbody>
              {CLASS_TIME_SLOTS.map((slot, slotIndex) => (
                <tr key={slot.start} className={slot.label ? "bg-[var(--dl-surface-2)]/70" : ""}>
                  <th className="border-b px-3 py-2 align-top text-[10.5px] font-semibold tabular-nums text-[var(--dl-ink-2)]" style={{ borderColor: "var(--dl-line)" }}>
                    {timeLabel(slot.start)}<span className="block font-normal text-[var(--dl-ink-3)]">{timeLabel(slot.end)}</span>
                  </th>
                  {slot.label ? (
                    <td colSpan={6} className="border-b px-3 py-2 text-center text-[10px] font-bold tracking-[.16em] text-[var(--dl-ink-3)]" style={{ borderColor: "var(--dl-line)" }}>{slot.label.toUpperCase()}</td>
                  ) : CLASS_DAYS.map((day, dayIndex) => {
                    const items = classSlots.filter((item) => item.day === dayIndex && item.start === slot.start);
                    return (
                      <td key={day} className="h-[58px] min-w-[120px] border-b border-l px-1.5 py-1 align-top" style={{ borderColor: "var(--dl-line)" }}>
                        {items.length ? <div className="space-y-1">{items.map((item) => (
                          <div key={item.id} className="group rounded-xl border border-blue-200 bg-blue-50 px-2 py-1.5 text-blue-950">
                            <p className="truncate text-[11px] font-semibold" title={item.title}>{item.title}</p>
                            {item.where && <p className="truncate text-[9.5px] text-blue-800/70" title={item.where}>{item.where}</p>}
                            <div className="mt-1 flex gap-2 text-[9px] font-semibold text-blue-800/75">
                              <button type="button" onClick={() => editClass(item)} className="inline-flex items-center gap-0.5 hover:text-blue-950"><Pencil className="h-2.5 w-2.5" /> Edit</button>
                              <button type="button" onClick={() => removeClass(item.id)} className="inline-flex items-center gap-0.5 hover:text-rose-700"><Trash2 className="h-2.5 w-2.5" /> Remove</button>
                            </div>
                          </div>
                        ))}</div> : <button type="button" onClick={() => startClassAt(dayIndex, slotIndex)} className="flex h-full min-h-[42px] w-full items-center justify-center gap-1 rounded-lg text-[10px] font-medium text-[var(--dl-ink-3)] hover:bg-[var(--dl-surface-2)] hover:text-[var(--dl-primary)]"><Plus className="h-3 w-3" /> Add class</button>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
}
