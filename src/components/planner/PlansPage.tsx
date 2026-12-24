"use client";

import { useState, type FormEvent } from "react";
import {
  BarChart3,
  CalendarCheck,
  Check,
  ChevronRight,
  Mountain,
  Plane,
  Plus,
  RotateCw,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { TONE, uid } from "./store";
import { daysUntil, plansStore, type Goal, type Trip } from "./data/plans";
import { weeklyReview } from "./WeeklyReview";

type Tab = "goals" | "trips" | "week" | "review";

const progress = (goal: Goal) =>
  goal.milestones.filter((item) => item.done).length / Math.max(1, goal.milestones.length);
const percent = (goal: Goal) => Math.round(progress(goal) * 100);
const tripDays = (trip: Trip) => Math.max(0, daysUntil(trip.date));
const toneInk = (tone: Goal["tone"]) => TONE[tone]?.ink ?? TONE.violet.ink;

const parseTripDate = (raw: string) => {
  const date = new Date(raw.includes("T") ? raw : `${raw}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getPackLabel = (item: Trip["list"][number]) => {
  const rec = item as Record<string, unknown>;
  return String(rec.title ?? rec.name ?? rec.label ?? rec.text ?? "Item");
};

export default function PlansPage() {
  const state = plansStore.use() ?? plansStore.get();
  const [tab, setTab] = useState<Tab>("goals");
  const [selectedId, setSelectedId] = useState(state.goals[0]?.id ?? "");
  const [addingGoal, setAddingGoal] = useState(false);
  const [newGoalName, setNewGoalName] = useState("");
  const [newGoalWhy, setNewGoalWhy] = useState("");
  const [newMilestone, setNewMilestone] = useState("");

  const currentYear = new Date().getFullYear();
  const selected = state.goals.find((goal) => goal.id === selectedId) ?? state.goals[0];

  // Fix: filter out past trips before picking the next upcoming one
  const nextTrip = [...state.trips]
    .filter((trip) => daysUntil(trip.date) >= 0)
    .sort((a, b) => daysUntil(a.date) - daysUntil(b.date))[0];

  const totalSteps = state.monthly.reduce((sum, value) => sum + value, 0);
  const doneCount = state.goals.reduce(
    (sum, goal) => sum + goal.milestones.filter((item) => item.done).length,
    0,
  );
  const totalCount = state.goals.reduce((sum, goal) => sum + goal.milestones.length, 0);
  const overallPct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  const toggleMilestone = (goalId: string, milestoneId: string) =>
    plansStore.update((current) => ({
      ...current,
      goals: current.goals.map((goal) =>
        goal.id === goalId
          ? {
            ...goal,
            milestones: goal.milestones.map((item) =>
              item.id === milestoneId ? { ...item, done: !item.done } : item,
            ),
          }
          : goal,
      ),
    }));

  const addMilestone = (e: FormEvent) => {
    e.preventDefault();
    const title = newMilestone.trim();
    if (!title || !selected) return;
    plansStore.update((current) => ({
      ...current,
      goals: current.goals.map((goal) =>
        goal.id === selected.id
          ? { ...goal, milestones: [...goal.milestones, { id: uid(), title, done: false }] }
          : goal,
      ),
    }));
    setNewMilestone("");
  };

  const handleCreateGoal = (e: FormEvent) => {
    e.preventDefault();
    const name = newGoalName.trim();
    if (!name) return;
    const goal: Goal = {
      id: uid(),
      name,
      short: name.split(/\s+/).slice(0, 2).join(" "),
      tone: "violet",
      why: newGoalWhy.trim(),
      milestones: [{ id: uid(), title: "First step", done: false }],
    };
    plansStore.update((current) => ({ ...current, goals: [...current.goals, goal] }));
    setSelectedId(goal.id);
    setNewGoalName("");
    setNewGoalWhy("");
    setAddingGoal(false);
    setTab("goals");
  };

  const togglePackingItem = (tripId: string, itemIndex: number) =>
    plansStore.update((current) => ({
      ...current,
      trips: current.trips.map((trip) =>
        trip.id === tripId
          ? {
            ...trip,
            list: trip.list.map((item, idx) =>
              idx === itemIndex ? { ...item, done: !item.done } : item,
            ),
          }
          : trip,
      ),
    }));

  return (
    <div className="space-y-6 pb-12">
      {/* Hero Header */}
      <header className="relative overflow-hidden rounded-[28px] border border-slate-200/80 bg-gradient-to-br from-white via-slate-50/70 to-violet-50/60 p-6 shadow-sm sm:p-8">
        <div
          className="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full bg-violet-200/35 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <p className="dl-eyebrow inline-flex items-center gap-1.5 rounded-full bg-violet-100/80 px-3 py-1 text-[10px] font-bold tracking-widest text-[var(--dl-tone-violet)]">
              <Sparkles className="h-3 w-3" /> PLANS · {currentYear}
            </p>
            <h1 className="dl-display mt-3 text-4xl tracking-tight text-slate-950 sm:text-5xl">
              Your year, step by step
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dl-ink-2)]">
              Goals as flags up the mountain, trips on postcards, and a weekly look back.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                onClick={() => weeklyReview.open()}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--dl-primary)] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.98]"
              >
                <CalendarCheck className="h-3.5 w-3.5" /> Weekly review
              </button>
              {nextTrip && (
                <button
                  onClick={() => setTab("trips")}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/90 px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-xs backdrop-blur transition hover:border-sky-300 hover:bg-sky-50/60"
                >
                  <Plane className="h-3.5 w-3.5 text-sky-600" />
                  <span>{nextTrip.name}</span>
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                    {tripDays(nextTrip) === 0 ? "Today" : `in ${tripDays(nextTrip)}d`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Stats Strip */}
          <div className="flex flex-wrap gap-3">
            <div className="rounded-2xl border border-white/80 bg-white/80 px-4 py-3 shadow-xs backdrop-blur">
              <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Milestones
              </p>
              <p className="dl-display mt-0.5 text-2xl text-slate-900">
                {doneCount}
                <span className="text-sm font-normal text-slate-400">/{totalCount}</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/80 bg-white/80 px-4 py-3 shadow-xs backdrop-blur">
              <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Completion
              </p>
              <p className="dl-display mt-0.5 text-2xl text-emerald-600">{overallPct}%</p>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-slate-200/80 bg-white/90 p-1.5 shadow-xs backdrop-blur"
        aria-label="Plans sections"
      >
        {(
          [
            ["goals", "Goals", state.goals.length],
            ["trips", "Trips & events", state.trips.length],
            ["week", "This week", null],
            ["review", "Weekly review", null],
          ] as [Tab, string, number | null][]
        ).map(([id, label, count]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all ${active
                  ? "bg-slate-950 text-white shadow-sm"
                  : "text-[var(--dl-ink-2)] hover:bg-slate-100 hover:text-slate-900"
                }`}
            >
              <span>{label}</span>
              {count !== null && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {tab === "goals" && (
        <>
          <section className="dl-card grid overflow-hidden border border-slate-200/80 shadow-sm lg:grid-cols-[1.6fr_1fr]">
            <MountainRoad
              goals={state.goals}
              selectedId={selected?.id}
              year={currentYear}
              onSelect={setSelectedId}
            />

            <div
              className="flex min-w-0 flex-col border-t bg-white p-5 sm:p-6 lg:border-t-0 lg:border-l"
              style={{ borderColor: "var(--dl-line)" }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                    <Mountain className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="dl-display text-xl">Goals {currentYear}</h2>
                    <p className="text-xs text-[var(--dl-ink-3)]">
                      {state.goals.length} {state.goals.length === 1 ? "goal" : "goals"} · tap a
                      flag or pill
                    </p>
                  </div>
                </div>
              </div>

              {/* Goal Selector Pills */}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {state.goals.map((goal) => {
                  const isSelected = selected?.id === goal.id;
                  return (
                    <button
                      key={goal.id}
                      onClick={() => setSelectedId(goal.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-all ${isSelected
                          ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                          : "border-slate-200 bg-slate-50/80 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                        }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: toneInk(goal.tone) }}
                      />
                      {goal.short ?? goal.name}
                    </button>
                  );
                })}
                <button
                  onClick={() => setAddingGoal((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-violet-300 bg-violet-50/50 px-3 py-1.5 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-100/70"
                >
                  {addingGoal ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                  {addingGoal ? "Cancel" : "New goal"}
                </button>
              </div>

              {/* Inline New Goal Form (replaces window.prompt) */}
              {addingGoal && (
                <form
                  onSubmit={handleCreateGoal}
                  className="mt-4 space-y-2.5 rounded-2xl border border-violet-200/80 bg-violet-50/40 p-3.5"
                >
                  <input
                    type="text"
                    value={newGoalName}
                    onChange={(e) => setNewGoalName(e.target.value)}
                    placeholder="What do you want to achieve?"
                    autoFocus
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                  />
                  <input
                    type="text"
                    value={newGoalWhy}
                    onChange={(e) => setNewGoalWhy(e.target.value)}
                    placeholder="Why does it matter? (optional)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!newGoalName.trim()}
                      className="rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40"
                    >
                      Add goal
                    </button>
                  </div>
                </form>
              )}

              {/* Selected Goal Detail */}
              {selected ? (
                <div className="mt-5 flex flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="dl-display text-2xl leading-tight text-slate-950">
                        {selected.name}
                      </h3>
                      {selected.why && (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--dl-ink-3)]">
                          {selected.why}
                        </p>
                      )}
                    </div>
                    <span
                      className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-white shadow-xs"
                      style={{ background: toneInk(selected.tone) }}
                    >
                      {percent(selected)}%
                    </span>
                  </div>

                  <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${percent(selected)}%`,
                        background: toneInk(selected.tone),
                      }}
                    />
                  </div>

                  <div className="mt-4 flex-1 space-y-1">
                    {selected.milestones.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => toggleMilestone(selected.id, item.id)}
                        className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-xs transition hover:bg-slate-50"
                      >
                        <span
                          className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-all ${item.done
                              ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                              : "border-slate-300 bg-white group-hover:border-slate-400"
                            }`}
                        >
                          {item.done && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <span
                          className={`transition-colors ${item.done
                              ? "text-[var(--dl-ink-3)] line-through"
                              : "font-medium text-slate-800"
                            }`}
                        >
                          {item.title}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Add Milestone Input */}
                  <form onSubmit={addMilestone} className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                    <input
                      type="text"
                      value={newMilestone}
                      onChange={(e) => setNewMilestone(e.target.value)}
                      placeholder="Add a milestone..."
                      className="min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs text-slate-800 outline-none transition focus:border-slate-400 focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={!newMilestone.trim()}
                      aria-label="Add milestone"
                      className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" /> Step
                    </button>
                  </form>
                </div>
              ) : (
                <EmptyPlans onAdd={() => setAddingGoal(true)} label="Add your first goal" />
              )}
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-[0.95fr_1.4fr]">
            {/* At a Glance */}
            <section className="dl-card border border-slate-200/80 p-5 shadow-sm sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                  <Target className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="dl-display text-xl">At a glance</h2>
                  <p className="text-xs text-[var(--dl-ink-3)]">
                    Every goal, one line each · tap to inspect
                  </p>
                </div>
              </div>
              <div className="mt-4 divide-y divide-slate-100">
                {state.goals.map((goal) => {
                  const pct = percent(goal);
                  const ink = toneInk(goal.tone);
                  const active = selected?.id === goal.id;
                  return (
                    <button
                      key={goal.id}
                      onClick={() => setSelectedId(goal.id)}
                      className={`group flex w-full items-center gap-3.5 rounded-xl px-2 py-3 text-left transition ${active ? "bg-slate-50" : "hover:bg-slate-50/70"
                        }`}
                    >
                      <ProgressRing value={pct} color={ink} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-slate-900">
                          {goal.name}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[var(--dl-ink-3)]">
                          {goal.milestones.filter((item) => item.done).length} of{" "}
                          {goal.milestones.length} milestones
                        </span>
                      </span>
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                        <span
                          className="block h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, background: ink }}
                        />
                      </span>
                    </button>
                  );
                })}
                {!state.goals.length && (
                  <p className="py-10 text-center text-xs text-[var(--dl-ink-3)]">
                    Your goals will appear here.
                  </p>
                )}
              </div>
            </section>

            {/* Monthly Chart */}
            <section className="dl-card border border-slate-200/80 p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-50 text-violet-600 ring-1 ring-violet-100">
                    <BarChart3 className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="dl-display text-xl">Milestones in {currentYear}</h2>
                    <p className="text-xs text-[var(--dl-ink-3)]">
                      Bars: monthly · line: cumulative total
                    </p>
                  </div>
                </div>
                <span className="dl-display text-2xl text-slate-900">
                  {totalSteps || doneCount}
                  <small className="ml-1 text-xs font-normal text-[var(--dl-ink-3)]">steps</small>
                </span>
              </div>
              <MonthlyChart values={state.monthly} year={currentYear} />
            </section>
          </div>
        </>
      )}

      {tab === "trips" && (
        <TripsPanel trips={state.trips} onTogglePack={togglePackingItem} />
      )}
      {tab === "week" && (
        <WeekPanel goals={state.goals} onToggleMilestone={toggleMilestone} />
      )}
      {tab === "review" && (
        <section className="dl-card flex flex-col items-start gap-4 border border-slate-200/80 bg-gradient-to-br from-white to-violet-50/40 p-7 shadow-sm">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
            <CalendarCheck className="h-5 w-5" />
          </span>
          <h2 className="dl-display text-2xl">A moment to look back</h2>
          <p className="max-w-lg text-sm leading-relaxed text-[var(--dl-ink-2)]">
            Review this week’s progress, notice what moved the needle, and decide what deserves your
            focus next.
          </p>
          <button
            onClick={() => weeklyReview.open()}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--dl-primary)] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:brightness-110"
          >
            <CalendarCheck className="h-4 w-4" /> Start weekly review
          </button>
        </section>
      )}
    </div>
  );
}

function ProgressRing({ value, color }: { value: number; color: string }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const offset = c - (value / 100) * c;
  return (
    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
      <svg className="h-10 w-10 -rotate-90" viewBox="0 0 40 40" aria-hidden>
        <circle cx="20" cy="20" r={r} fill="none" stroke="#f1f5f9" strokeWidth="3.5" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute text-[9px] font-bold" style={{ color }}>
        {value}%
      </span>
    </span>
  );
}

function MountainRoad({
  goals,
  selectedId,
  year,
  onSelect,
}: {
  goals: Goal[];
  selectedId?: string;
  year: number;
  onSelect: (id: string) => void;
}) {
  const overall = Math.round(
    (goals.reduce((sum, goal) => sum + progress(goal), 0) / Math.max(1, goals.length)) * 100,
  );

  return (
    <div className="relative min-h-[360px] overflow-hidden bg-sky-300 lg:min-h-[440px]">
      <svg
        viewBox="0 0 760 440"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        <defs>
          <linearGradient id="plan-sky" x2="0" y2="1">
            <stop stopColor="#63a8e5" />
            <stop offset="0.65" stopColor="#b7dcfa" />
            <stop offset="1" stopColor="#e5f2ff" />
          </linearGradient>
          <radialGradient id="plan-sun" cx="82%" cy="18%" r="24%">
            <stop stopColor="#fff7d6" stopOpacity="0.9" />
            <stop offset="1" stopColor="#fff7d6" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="760" height="440" fill="url(#plan-sky)" />
        <rect width="760" height="440" fill="url(#plan-sun)" />
        {/* Far & Mid Peaks */}
        <path d="M0 295 205 135 372 290 500 70 760 300V440H0Z" fill="#9fb9d2" />
        <path d="M500 70 548 112 522 122 504 106 480 120 462 104Z" fill="#f1f7fd" opacity="0.85" />
        <path d="M170 285 410 120 570 300 690 182 760 248V440H130Z" fill="#7d95b8" />
        <path d="M0 345 230 300 385 332 535 312 760 340V440H0Z" fill="#76a56e" />
        {/* Winding Road */}
        <path
          d="M-10 365C120 340 210 330 290 316S385 282 430 270 510 240 545 206 600 168 640 142 700 92 775 50"
          fill="none"
          stroke="#d9dde8"
          strokeWidth="26"
        />
        <path
          d="M-10 365C120 340 210 330 290 316S385 282 430 270 510 240 545 206 600 168 640 142 700 92 775 50"
          fill="none"
          stroke="white"
          strokeWidth="2"
          strokeDasharray="9 9"
        />
      </svg>

      <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur">
        <Mountain className="h-3.5 w-3.5 text-emerald-600" /> {overall}% of the way up
      </div>
      <span className="absolute top-4 right-4 rounded-full bg-slate-900/15 px-3 py-1 text-xs font-bold text-slate-800 backdrop-blur-xs">
        {year} ⚑
      </span>

      {/* Dynamically spaced flags anchored at pin base so none clip or overlap */}
      {goals.map((goal, index) => {
        const x =
          goals.length === 1 ? 50 : 16 + (index / (goals.length - 1)) * 68;
        const y = 88 - percent(goal) * 0.5;
        const active = goal.id === selectedId;
        const ink = toneInk(goal.tone);

        return (
          <button
            key={goal.id}
            onClick={() => onSelect(goal.id)}
            style={{ left: `${x}%`, top: `${y}%` }}
            className={`group absolute flex -translate-x-1/2 -translate-y-full flex-col items-center transition-all duration-300 ${active ? "z-20 scale-105" : "z-10 hover:z-20 hover:scale-105"
              }`}
          >
            <span
              className={`mb-1.5 block max-w-[130px] truncate rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-sm transition ${active
                  ? "bg-slate-950 text-white ring-2 ring-white/80"
                  : "bg-white/95 text-slate-800 group-hover:bg-white"
                }`}
            >
              {percent(goal)}% · {goal.short ?? goal.name}
            </span>
            <span className="relative block h-8 w-0.5 bg-slate-800">
              <span
                className="absolute top-0 left-0.5 block h-3.5 w-5"
                style={{
                  background: ink,
                  clipPath: "polygon(0 0,100% 28%,0 100%)",
                }}
              />
            </span>
            <span
              className={`-mt-1 block h-3.5 w-3.5 rounded-full border-[3px] border-white shadow transition ${active ? "scale-110 ring-4 ring-white/50" : ""
                }`}
              style={{ background: active ? ink : "#334155" }}
            />
          </button>
        );
      })}
    </div>
  );
}

function MonthlyChart({ values, year }: { values: number[]; year: number }) {
  const safeValues = values.length ? values : Array(12).fill(0);
  const cumulative = safeValues.reduce<number[]>((acc, val) => {
    acc.push((acc[acc.length - 1] ?? 0) + val);
    return acc;
  }, []);

  const maxBar = Math.max(1, ...safeValues);
  const maxCum = Math.max(1, cumulative[cumulative.length - 1] ?? 1);

  const linePoints = cumulative
    .map((sum, i) => {
      const x = ((i + 0.5) / safeValues.length) * 100;
      const y = 100 - (sum / maxCum) * 86 - 4;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="mt-6">
      <div className="relative h-52 border-b border-slate-200/80 px-1">
        {/* Subtle horizontal guide lines */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-6">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="w-full border-t border-dashed border-slate-100" />
          ))}
        </div>

        {/* Bars */}
        <div className="relative z-10 flex h-full items-end justify-between gap-1.5">
          {safeValues.map((value, index) => {
            const month = new Date(year, index, 1).toLocaleDateString("en", { month: "short" });
            const barPct = value === 0 ? 3 : Math.max(8, (value / maxBar) * 86);
            return (
              <div
                key={month}
                className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              >
                <div className="relative flex h-[86%] w-full items-end justify-center">
                  <span
                    className="w-[64%] rounded-t-lg bg-gradient-to-t from-violet-600 to-violet-400 transition-all duration-300 group-hover:brightness-110"
                    style={{ height: `${barPct}%` }}
                  />
                  <span className="pointer-events-none absolute -top-6 rounded-md bg-slate-900 px-1.5 py-0.5 text-[9px] font-semibold text-white opacity-0 shadow-xs transition group-hover:opacity-100">
                    +{value} ({cumulative[index]})
                  </span>
                </div>
                <span className="text-[10px] font-medium text-[var(--dl-ink-3)]">{month}</span>
              </div>
            );
          })}
        </div>

        {/* Normalized Running Total SVG Line */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-1 top-0 z-20 h-[86%] w-[calc(100%-0.5rem)] overflow-visible"
          aria-hidden
        >
          <polyline
            fill="none"
            stroke="#2563eb"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePoints}
          />
        </svg>
      </div>
    </div>
  );
}

function TripsPanel({
  trips,
  onTogglePack,
}: {
  trips: Trip[];
  onTogglePack: (tripId: string, itemIndex: number) => void;
}) {
  return (
    <section className="dl-card border border-slate-200/80 p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
          <Plane className="h-4 w-4" />
        </span>
        <div>
          <h2 className="dl-display text-xl">Trips & events</h2>
          <p className="text-xs text-[var(--dl-ink-3)]">
            Flip any postcard to view and check off its packing list
          </p>
        </div>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {trips.length ? (
          trips.map((trip) => (
            <TripCard key={trip.id} trip={trip} onTogglePack={onTogglePack} />
          ))
        ) : (
          <p className="rounded-2xl bg-[var(--dl-surface-2)] p-6 text-sm text-[var(--dl-ink-3)] sm:col-span-2 xl:col-span-3">
            No trips or events planned yet.
          </p>
        )}
      </div>
    </section>
  );
}

function TripCard({
  trip,
  onTogglePack,
}: {
  trip: Trip;
  onTogglePack: (tripId: string, itemIndex: number) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const days = tripDays(trip);
  const parsedDate = parseTripDate(trip.date);
  const packedCount = trip.list.filter((item) => item.done).length;

  const bg =
    trip.scene === "beach"
      ? "linear-gradient(180deg,#ffbd91,#ffe0bd 48%,#64c4e2 49%,#73c9e7 72%,#a68e62 73%)"
      : trip.scene === "city"
        ? "linear-gradient(180deg,#fa8fc5,#f9c3de 58%,#6a9fc0 59%,#466b87)"
        : "linear-gradient(180deg,#7fe0c0,#b7f0d6 58%,#94b878 59%,#53724f)";

  if (flipped) {
    return (
      <div className="flex h-64 flex-col overflow-hidden rounded-[24px] border border-slate-200 bg-white p-4 shadow-md transition-all">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">{trip.name}</p>
            <p className="text-[10px] font-medium text-slate-500">
              {packedCount}/{trip.list.length} packed
            </p>
          </div>
          <button
            onClick={() => setFlipped(false)}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <RotateCw className="h-3 w-3" /> Postcard
          </button>
        </div>

        <div className="mt-2.5 flex-1 space-y-1 overflow-y-auto pr-1">
          {trip.list.length ? (
            trip.list.map((item, idx) => (
              <button
                key={idx}
                onClick={() => onTogglePack(trip.id, idx)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-slate-50"
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${item.done
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-300 bg-white"
                    }`}
                >
                  {item.done && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                <span className={item.done ? "text-slate-400 line-through" : "text-slate-800"}>
                  {getPackLabel(item)}
                </span>
              </button>
            ))
          ) : (
            <p className="py-8 text-center text-xs text-slate-400">No packing items yet.</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => setFlipped(true)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setFlipped(true);
        }
      }}
      className="group relative h-64 cursor-pointer overflow-hidden rounded-[24px] p-4 text-left text-white shadow-md transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
      style={{ background: bg }}
    >
      <span className="rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold text-slate-700 shadow-xs">
        {trip.place}
      </span>
      <span className="absolute top-4 right-4 rotate-6 rounded-sm border-2 border-dashed border-white bg-white/85 px-2 py-1.5 text-[10px] font-bold text-sky-700 shadow-xs">
        {parsedDate
          ? parsedDate.toLocaleDateString("en", { month: "short" }).toUpperCase()
          : "TBD"}
      </span>
      {trip.scene === "beach" ? (
        <span className="absolute top-20 left-7 text-4xl drop-shadow">☀</span>
      ) : trip.scene === "city" ? (
        <span className="absolute top-20 left-1/2 -translate-x-1/2 text-6xl text-white drop-shadow">
          ♜
        </span>
      ) : (
        <span className="absolute top-24 left-1/2 -translate-x-1/2 text-5xl drop-shadow">🏁</span>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/55 via-black/25 to-transparent p-4 pt-16">
        <div>
          <span className="dl-display block text-4xl leading-none">
            {days}
            <small className="ml-1 text-lg font-normal">days</small>
          </span>
          <span className="mt-1 block text-sm font-semibold">{trip.name}</span>
          <span className="mt-0.5 block text-[10px] opacity-85">
            {parsedDate
              ? parsedDate.toLocaleDateString("en", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })
              : trip.date}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-semibold backdrop-blur-xs transition group-hover:bg-white/30">
          <RotateCw className="h-3 w-3" /> {packedCount}/{trip.list.length}
        </span>
      </div>
    </div>
  );
}

function WeekPanel({
  goals,
  onToggleMilestone,
}: {
  goals: Goal[];
  onToggleMilestone: (goalId: string, milestoneId: string) => void;
}) {
  const nextSteps = goals.flatMap((goal) => {
    const next = goal.milestones.find((m) => !m.done);
    return next ? [{ goal, milestone: next }] : [];
  });

  return (
    <section className="dl-card border border-slate-200/80 p-6 shadow-sm">
      <h2 className="dl-display text-2xl">This week</h2>
      <p className="mt-1 text-sm text-[var(--dl-ink-2)]">
        The next open milestone from each active goal.
      </p>

      {nextSteps.length ? (
        <div className="mt-5 divide-y divide-slate-100">
          {nextSteps.map(({ goal, milestone }) => (
            <button
              key={milestone.id}
              onClick={() => onToggleMilestone(goal.id, milestone.id)}
              className="group flex w-full items-center gap-3.5 rounded-xl px-2 py-3 text-left transition hover:bg-slate-50"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white transition group-hover:border-emerald-500" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">{milestone.title}</span>
                <span className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--dl-ink-3)]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: toneInk(goal.tone) }}
                  />
                  {goal.name}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-6 rounded-2xl bg-[var(--dl-surface-2)] p-5 text-sm text-[var(--dl-ink-3)]">
          All milestones are complete—add new steps or goals to queue up this week.
        </p>
      )}
    </section>
  );
}

function EmptyPlans({ onAdd, label }: { onAdd: () => void; label: string }) {
  return (
    <button
      onClick={onAdd}
      className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-6 text-sm font-semibold text-[var(--dl-primary)] transition hover:border-violet-400 hover:bg-violet-50/40"
    >
      <Plus className="h-4 w-4" /> {label}
      <ChevronRight className="h-4 w-4" />
    </button>
  );
}