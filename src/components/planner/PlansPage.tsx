"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronRight,
  ClipboardCheck,
  GripVertical,
  Maximize2,
  Mountain,
  Plane,
  Plus,
  RotateCw,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { TONE, uid } from "./store";
import { daysUntil, plansStore, type Goal, type Trip } from "./data/plans";
import { weeklyReview } from "./WeeklyReview";

type Tab = "goals" | "trips" | "week" | "review";

const ROAD_PATH =
  "M70 420 C 180 410, 230 380, 300 360 S 420 350, 450 300 S 520 250, 560 230 S 640 190, 650 150 S 700 100, 735 78";

const progress = (goal: Goal) =>
  goal.milestones.filter((item) => item.done).length / Math.max(1, goal.milestones.length);
const percent = (goal: Goal) => Math.round(progress(goal) * 100);
const tripDays = (trip: Trip) => Math.max(0, daysUntil(trip.date));
const toneInk = (tone: Goal["tone"]) => TONE[tone]?.ink ?? TONE.violet.ink;
const GOAL_HABITS = [
  ["water", "Water"],
  ["read", "Read"],
  ["move", "Move"],
  ["breathe", "Breathe"],
  ["journal", "Journal"],
  ["sleep", "Sleep by 11"],
] as const;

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
  const [newGoalFirstStep, setNewGoalFirstStep] = useState("");
  const [newGoalTarget, setNewGoalTarget] = useState("");
  const [newGoalPace, setNewGoalPace] = useState("");
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);

  const targetYear = new Date().getFullYear() + 1;
  const selected = state.goals.find((goal) => goal.id === selectedId) ?? state.goals[0];

  // Filter out past trips before picking the soonest upcoming trip
  const nextTrip = [...state.trips]
    .filter((trip) => daysUntil(trip.date) >= 0)
    .sort((a, b) => daysUntil(a.date) - daysUntil(b.date))[0];

  const totalSteps = state.monthly.reduce((sum, value) => sum + value, 0);
  const doneCount = state.goals.reduce(
    (sum, goal) => sum + goal.milestones.filter((item) => item.done).length,
    0,
  );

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

  const createGoal = (e: FormEvent) => {
    e.preventDefault();
    const name = newGoalName.trim();
    if (!name) return;
    const tones = Object.keys(TONE) as Goal["tone"][];
    const tone = tones[state.goals.length % tones.length] ?? "violet";
    const goal: Goal = {
      id: uid(),
      name,
      short: name.split(/\s+/).slice(0, 2).join(" "),
      tone,
      why: newGoalWhy.trim(),
      firstStep: newGoalFirstStep.trim(),
      due: newGoalTarget || undefined,
      pace: newGoalPace.trim(),
      milestones: [{ id: uid(), title: newGoalFirstStep.trim() || "First step", done: false }],
    };
    plansStore.update((current) => ({ ...current, goals: [...current.goals, goal] }));
    setSelectedId(goal.id);
    setNewGoalName("");
    setNewGoalWhy("");
    setNewGoalFirstStep("");
    setNewGoalTarget("");
    setNewGoalPace("");
    setAddingGoal(false);
    setTab("goals");
    setGoalSheetOpen(true);
  };

  const addMilestone = (goalId: string, title: string) => {
    plansStore.update((current) => ({
      ...current,
      goals: current.goals.map((goal) => goal.id === goalId
        ? { ...goal, milestones: [...goal.milestones, { id: uid(), title, done: false }] }
        : goal),
    }));
  };

  const patchGoal = (goalId: string, patch: Partial<Goal>) =>
    plansStore.update((current) => ({
      ...current,
      goals: current.goals.map((goal) => goal.id === goalId ? { ...goal, ...patch } : goal),
    }));

  const reorderMilestones = (goalId: string, fromId: string, toId: string) => {
    if (!fromId || fromId === toId) return;
    plansStore.update((current) => ({
      ...current,
      goals: current.goals.map((goal) => {
        if (goal.id !== goalId) return goal;
        const milestones = [...goal.milestones];
        const from = milestones.findIndex((item) => item.id === fromId);
        const to = milestones.findIndex((item) => item.id === toId);
        if (from < 0 || to < 0) return goal;
        const [moved] = milestones.splice(from, 1);
        milestones.splice(to, 0, moved);
        return { ...goal, milestones };
      }),
    }));
  };

  const deleteGoal = (goalId: string) => {
    const remaining = state.goals.filter((goal) => goal.id !== goalId);
    plansStore.update((current) => ({ ...current, goals: current.goals.filter((goal) => goal.id !== goalId) }));
    setSelectedId(remaining[0]?.id ?? "");
    setGoalSheetOpen(false);
  };

  const toggleGoalHabit = (goalId: string, habitId: string) => {
    const goal = state.goals.find((item) => item.id === goalId);
    if (!goal) return;
    const habits = goal.habits ?? [];
    patchGoal(goalId, { habits: habits.includes(habitId) ? habits.filter((id) => id !== habitId) : [...habits, habitId] });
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

  const addPackingItem = (tripId: string, text: string) =>
    plansStore.update((current) => ({
      ...current,
      trips: current.trips.map((trip) => trip.id === tripId
        ? { ...trip, list: [...trip.list, { id: uid(), text, done: false }] }
        : trip),
    }));

  const createTrip = (draft: { name: string; date: string; place: string; scene: Trip["scene"] }) => {
    const tones = Object.keys(TONE) as Trip["tone"][];
    const trip: Trip = {
      id: uid(),
      ...draft,
      tone: tones[state.trips.length % tones.length] ?? "violet",
      list: [],
    };
    plansStore.update((current) => ({ ...current, trips: [...current.trips, trip] }));
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Embedded keyframes matching reference animations */}
      <style>{`
        @keyframes plDrift {
          0% { transform: translateX(-120px); }
          100% { transform: translateX(1120px); }
        }
        @keyframes plSway {
          0%, 100% { transform: rotate(-1.6deg); }
          50% { transform: rotate(1.6deg); }
        }
        @keyframes plCloth {
          0%, 100% { transform: skewY(0deg) scaleX(1); }
          50% { transform: skewY(4deg) scaleX(0.94); }
        }
        @keyframes plBob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-2.5px); }
        }
        .pl-drift { animation: plDrift 90s linear infinite; }
        .pl-sway { animation: plSway 4.5s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 100%; }
        .pl-cloth { animation: plCloth 2.8s ease-in-out infinite; transform-box: fill-box; transform-origin: 0% 50%; }
        .pl-climber { animation: plBob 1.9s ease-in-out infinite; }
        .pl-flag { cursor: pointer; transition: transform 0.25s cubic-bezier(0.34, 1.4, 0.64, 1); transform-box: fill-box; transform-origin: 50% 50%; }
        .pl-flag:hover { transform: translateY(-3px); }
      `}</style>

      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 pt-2 sm:pt-4">
        <div className="min-w-0">
          <p className="dl-eyebrow">Plans</p>
          <h1 className="dl-display mt-1 text-[40px] leading-[1.02] sm:text-[52px]">
            Your year, step by step
          </h1>
          <p className="mt-2 max-w-[560px] text-[14.5px] text-[var(--dl-ink-2)]">
            What you want to achieve: goals as flags up the mountain, trips on postcards, and a
            weekly look back.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => weeklyReview.open()} className="dl-btn dl-btn-primary h-10">
            <ClipboardCheck className="h-4 w-4" /> Weekly review
          </button>
          {nextTrip && (
            <button
              onClick={() => setTab("trips")}
              className="inline-flex items-center gap-2 rounded-full border bg-white px-4 py-2 text-[13px] font-semibold transition-colors hover:bg-[var(--dl-surface-2)]"
              style={{ borderColor: "var(--dl-line)" }}
            >
              <Plane className="h-4 w-4 text-[var(--dl-sky)]" />
              {nextTrip.name} in {tripDays(nextTrip)} days
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="dl-hscroll -mx-1 mb-5 flex gap-1 overflow-x-auto px-1" role="tablist">
        <div
          className="flex shrink-0 gap-1 rounded-full border bg-white p-1"
          style={{ borderColor: "var(--dl-line)", boxShadow: "var(--dl-shadow)" }}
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
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className="relative flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors"
                style={{ color: active ? "#ffffff" : "var(--dl-ink-2)" }}
              >
                {active && (
                  <span
                    className="absolute inset-0 rounded-full"
                    style={{ background: "var(--dl-solid)" }}
                  />
                )}
                <span className="relative">{label}</span>
                {count !== null && (
                  <span className="relative text-[11.5px] opacity-60">{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Goals Tab */}
      {tab === "goals" && (
        <>
          <div className="dl-card flex h-full min-w-0 flex-col overflow-hidden">
            <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_330px]">
              <MountainRoad
                goals={state.goals}
                selectedId={selected?.id}
                year={targetYear}
                onSelect={setSelectedId}
              />

              <div
                className="flex flex-col border-t p-5 sm:p-6 lg:border-t-0 lg:border-l"
                style={{ borderColor: "var(--dl-line)" }}
              >
                <div className="mb-4 flex items-start gap-3">
                  <span
                    className="dl-wiggle flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                    style={{
                      background: "var(--dl-soft-green)",
                      color: "var(--dl-tone-green)",
                    }}
                  >
                    <Mountain className="h-[18px] w-[18px]" strokeWidth={2.1} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="dl-display truncate text-[22px] leading-[1.1] text-[var(--dl-ink)]">
                      Goals {targetYear}
                    </h3>
                    <p className="mt-0.5 truncate text-[13px] text-[var(--dl-ink-2)]">
                      {state.goals.length} {state.goals.length === 1 ? "goal" : "goals"} · tap a
                      flag or a name
                    </p>
                  </div>
                </div>

                {/* Goal Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {state.goals.map((goal) => {
                    const active = selected?.id === goal.id;
                    return (
                      <button
                        key={goal.id}
                        onClick={() => setSelectedId(goal.id)}
                        className="dl-chip h-7 px-3"
                        style={
                          active
                            ? {
                              background: "var(--dl-solid)",
                              color: "#ffffff",
                              border: "1px solid var(--dl-line)",
                            }
                            : {
                              background: "var(--dl-surface-2)",
                              color: "var(--dl-ink-2)",
                              border: "1px solid var(--dl-line)",
                            }
                        }
                      >
                        {goal.short ?? goal.name}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => {
                      setAddingGoal((value) => !value);
                      setGoalSheetOpen(false);
                    }}
                    className="dl-chip h-7 gap-1 px-3"
                    style={{
                      background: "var(--dl-surface)",
                      color: "var(--dl-primary)",
                      border: "1px dashed var(--dl-primary)",
                    }}
                  >
                    {addingGoal ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                    {addingGoal ? "Cancel" : "New goal"}
                  </button>
                </div>

                {/* Selected Goal Details */}
                {selected ? (
                  <div className="mt-5 rounded-2xl bg-[var(--dl-surface-2)] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="dl-display truncate text-[22px] leading-tight">{selected.name}</p>
                        <p className="mt-1 text-xs text-[var(--dl-ink-3)]">{percent(selected)}% · {selected.milestones.find((item) => !item.done)?.title ?? "All steps complete"}</p>
                      </div>
                      <button onClick={() => setGoalSheetOpen(true)} className="dl-btn dl-btn-ghost h-8 shrink-0 px-3 text-[12px]"><Maximize2 className="h-3.5 w-3.5" /> Open</button>
                    </div>
                  </div>
                ) : (
                  <EmptyPlans onAdd={() => setAddingGoal(true)} label="Add your first goal" />
                )}
              </div>
            </div>
          </div>

          {/* Bottom 2-Column Grid */}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            {/* At a glance */}
            <div className="dl-card flex h-full min-w-0 flex-col p-5 sm:p-6">
              <div className="mb-5 flex items-start gap-3">
                <span
                  className="dl-wiggle flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                  style={{
                    background: "var(--dl-soft-green)",
                    color: "var(--dl-tone-green)",
                  }}
                >
                  <Target className="h-[18px] w-[18px]" strokeWidth={2.1} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="dl-display truncate text-[22px] leading-[1.1] text-[var(--dl-ink)]">
                    At a glance
                  </h3>
                  <p className="mt-0.5 truncate text-[13px] text-[var(--dl-ink-2)]">
                    Every goal, one line each · tap to open
                  </p>
                </div>
              </div>

              <div
                className="flex flex-1 flex-col divide-y"
                style={{ borderColor: "var(--dl-line)" }}
              >
                {state.goals.map((goal) => {
                  const pct = percent(goal);
                  const ink = toneInk(goal.tone);
                  const r = 19;
                  const circ = 2 * Math.PI * r;
                  const offset = circ * (1 - pct / 100);
                  return (
                    <button
                      key={goal.id}
                      aria-label={`Open ${goal.name}`}
                      onClick={() => {
                        setSelectedId(goal.id);
                        setTab("goals");
                        setGoalSheetOpen(true);
                      }}
                      className="flex flex-1 items-center gap-3 py-3 text-left first:pt-0 last:pb-0"
                      style={{ borderColor: "var(--dl-line)" }}
                    >
                      <div className="relative shrink-0">
                        <svg width="48" height="48" className="-rotate-90" aria-hidden="true">
                          <circle
                            cx="24"
                            cy="24"
                            r={r}
                            fill="none"
                            stroke="var(--dl-track)"
                            strokeWidth="5"
                          />
                          <circle
                            cx="24"
                            cy="24"
                            r={r}
                            fill="none"
                            stroke={ink}
                            strokeWidth="5"
                            strokeLinecap="round"
                            strokeDasharray={circ}
                            strokeDashoffset={offset}
                            style={{ transition: "stroke-dashoffset 0.4s ease" }}
                          />
                        </svg>
                        <span className="absolute inset-0 flex items-center justify-center text-[11.5px] font-bold tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold">{goal.name}</p>
                        <p className="text-[12px] text-[var(--dl-ink-3)]">
                          {goal.milestones.filter((item) => item.done).length} of{" "}
                          {goal.milestones.length} milestones
                        </p>
                      </div>
                      <div
                        className="hidden w-16 overflow-hidden rounded-full bg-[var(--dl-track)] sm:block"
                        style={{ height: 6 }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ background: ink, width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
                {!state.goals.length && (
                  <p className="py-8 text-center text-[13px] text-[var(--dl-ink-3)]">
                    Your goals will appear here.
                  </p>
                )}
              </div>
            </div>

            {/* Milestones this year */}
            <div className="dl-card flex h-full min-w-0 flex-col p-5 sm:p-6">
              <div className="mb-5 flex items-start gap-3">
                <span
                  className="dl-wiggle flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
                  style={{
                    background: "var(--dl-soft-violet)",
                    color: "var(--dl-tone-violet)",
                  }}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M13 17V9" />
                    <path d="M18 17V5" />
                    <path d="M3 3v16a2 2 0 0 0 2 2h16" />
                    <path d="M8 17v-3" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="dl-display truncate text-[22px] leading-[1.1] text-[var(--dl-ink)]">
                    Milestones this year
                  </h3>
                  <p className="mt-0.5 truncate text-[13px] text-[var(--dl-ink-2)]">
                    Bars: ticked each month · line: running total
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="dl-display text-[30px] leading-none">
                    <span>{totalSteps || doneCount}</span>
                    <span className="ml-1 text-[13px] text-[var(--dl-ink-3)]">steps</span>
                  </p>
                </div>
              </div>

              <MonthlyChart values={state.monthly} />
            </div>
          </div>
        </>
      )}

      {tab === "trips" && <TripsPanel trips={state.trips} onTogglePack={togglePackingItem} onAddPackItem={addPackingItem} onAddTrip={createTrip} />}
      {tab === "week" && <WeekPanel goals={state.goals} onToggleMilestone={toggleMilestone} />}
      {tab === "review" && (
        <section className="dl-card flex flex-col items-start gap-4 p-6">
          <h2 className="dl-display text-2xl">A moment to look back</h2>
          <p className="text-sm text-[var(--dl-ink-2)]">
            Review this week’s progress, notice what mattered, and choose what comes next.
          </p>
          <button onClick={() => weeklyReview.open()} className="dl-btn dl-btn-primary h-10">
            <ClipboardCheck className="h-4 w-4" /> Start weekly review
          </button>
        </section>
      )}
      {tab === "goals" && goalSheetOpen && selected && (
        <GoalSideCard
          goal={selected}
          monthly={state.monthly}
          onClose={() => setGoalSheetOpen(false)}
          onPatch={(patch) => patchGoal(selected.id, patch)}
          onToggleMilestone={(milestoneId) => toggleMilestone(selected.id, milestoneId)}
          onReorder={(fromId, toId) => reorderMilestones(selected.id, fromId, toId)}
          onAddMilestone={(title) => addMilestone(selected.id, title)}
          onToggleHabit={(habitId) => toggleGoalHabit(selected.id, habitId)}
          onDelete={() => deleteGoal(selected.id)}
        />
      )}
      {tab === "goals" && addingGoal && (
        <NewGoalSideCard
          name={newGoalName}
          why={newGoalWhy}
          firstStep={newGoalFirstStep}
          target={newGoalTarget}
          pace={newGoalPace}
          onNameChange={setNewGoalName}
          onWhyChange={setNewGoalWhy}
          onFirstStepChange={setNewGoalFirstStep}
          onTargetChange={setNewGoalTarget}
          onPaceChange={setNewGoalPace}
          onSubmit={createGoal}
          onClose={() => {
            setAddingGoal(false);
            setNewGoalName("");
            setNewGoalWhy("");
            setNewGoalFirstStep("");
            setNewGoalTarget("");
            setNewGoalPace("");
          }}
        />
      )}
    </div>
  );
}

function GoalSideCard({
  goal,
  monthly,
  onClose,
  onPatch,
  onToggleMilestone,
  onReorder,
  onAddMilestone,
  onToggleHabit,
  onDelete,
}: {
  goal: Goal;
  monthly: number[];
  onClose: () => void;
  onPatch: (patch: Partial<Goal>) => void;
  onToggleMilestone: (id: string) => void;
  onReorder: (fromId: string, toId: string) => void;
  onAddMilestone: (title: string) => void;
  onToggleHabit: (id: string) => void;
  onDelete: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const pct = percent(goal);
  const nextStep = goal.milestones.find((item) => !item.done);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      <motion.div className="fixed inset-0 z-[70] flex justify-end bg-[#0e1530]/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
        <motion.aside
          role="dialog"
          aria-modal="true"
          aria-label={`${goal.name} goal`}
          initial={{ x: 36, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 36, opacity: 0 }}
          transition={{ type: "spring", stiffness: 360, damping: 34 }}
          onClick={(event) => event.stopPropagation()}
          className="dl-scroll flex h-full w-full max-w-[480px] flex-col overflow-y-auto bg-white shadow-2xl sm:m-3 sm:h-[calc(100%-24px)] sm:rounded-[28px]"
        >
          <header className="sticky top-0 z-10 border-b bg-white/95 px-5 py-4 backdrop-blur sm:px-6" style={{ borderColor: "var(--dl-line)" }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="dl-eyebrow">Goal</p>
                <h2 className="dl-display mt-1 truncate text-[27px] leading-tight">{goal.name}</h2>
              </div>
              <button onClick={onClose} aria-label="Close goal details" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--dl-surface-2)] hover:bg-slate-200"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 flex items-center gap-3"><span className="text-sm font-bold" style={{ color: toneInk(goal.tone) }}>{pct}%</span><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: toneInk(goal.tone) }} /></div></div>
          </header>

          <div className="space-y-6 p-5 sm:p-6">
            <section>
              <p className="dl-eyebrow">Next step</p>
              <p className="mt-1 text-sm font-semibold">{nextStep?.title ?? "All milestones complete"}</p>
              <label className="mt-3 block"><span className="dl-eyebrow">First small step</span><input value={goal.firstStep ?? ""} onChange={(event) => onPatch({ firstStep: event.target.value })} placeholder="First small step" className="dl-input mt-1.5 h-10 w-full" /></label>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="block"><span className="dl-eyebrow">Target</span><input type="date" value={goal.due ?? ""} onChange={(event) => onPatch({ due: event.target.value })} className="dl-input mt-1.5 h-10 w-full min-w-0 px-2" /></label>
                <label className="block"><span className="dl-eyebrow">Pace</span><input value={goal.pace ?? ""} onChange={(event) => onPatch({ pace: event.target.value })} placeholder="— per milestone" className="dl-input mt-1.5 h-10 w-full min-w-0" /></label>
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-bold">Milestones</h3><p className="mt-0.5 text-[11px] text-[var(--dl-ink-3)]">Drag to reorder</p></div><button onClick={() => setAdding((value) => !value)} className="dl-btn dl-btn-ghost h-9 px-3 text-xs"><Plus className="h-3.5 w-3.5" /> Add</button></div>
              <div className="mt-2 divide-y" style={{ borderColor: "var(--dl-line)" }}>
                {goal.milestones.map((item) => <div key={item.id} draggable onDragStart={(event) => { event.dataTransfer.setData("text/plain", item.id); event.dataTransfer.effectAllowed = "move"; }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); onReorder(event.dataTransfer.getData("text/plain"), item.id); }} className="flex items-center gap-2 py-2.5">
                  <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[var(--dl-ink-3)]" />
                  <button onClick={() => onToggleMilestone(item.id)} className="dl-check shrink-0 rounded-full" data-on={item.done ? "true" : "false"} aria-label={item.done ? "Mark not done" : "Mark done"}>{item.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</button>
                  <span className={`min-w-0 flex-1 text-sm ${item.done ? "text-[var(--dl-ink-3)] line-through" : ""}`}>{item.title}</span>
                </div>)}
                {!goal.milestones.length && <p className="py-4 text-sm text-[var(--dl-ink-3)]">No milestones yet.</p>}
              </div>
              {adding && <form onSubmit={(event) => { event.preventDefault(); const clean = title.trim(); if (!clean) return; onAddMilestone(clean); setTitle(""); setAdding(false); }} className="mt-3 flex gap-2"><input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Milestone name" className="dl-input h-10 min-w-0 flex-1" /><button type="submit" disabled={!title.trim()} className="dl-btn dl-btn-primary h-10 px-4 text-xs disabled:opacity-40">Add</button></form>}
            </section>

            <section className="rounded-2xl bg-[var(--dl-surface-2)] p-4">
              <div className="flex items-center justify-between"><div><h3 className="text-sm font-bold">Progress this year</h3><p className="mt-0.5 text-[11px] text-[var(--dl-ink-3)]">Milestones over the year</p></div><span className="text-xs font-bold">{goal.milestones.filter((item) => item.done).length}/{goal.milestones.length}</span></div>
              <div className="mt-4 flex h-16 items-end gap-1">{monthly.map((value, index) => <span key={index} title={`${value} milestones`} className="min-w-0 flex-1 rounded-t-sm" style={{ height: `${Math.max(4, Math.min(100, value * 13))}%`, background: toneInk(goal.tone), opacity: 0.72 }} />)}</div>
              <div className="mt-1 flex justify-between text-[9px] text-[var(--dl-ink-3)]"><span>Jan</span><span>Jun</span><span>Dec</span></div>
            </section>

            <section>
              <div className="flex items-center justify-between"><h3 className="text-sm font-bold">Habits that feed it</h3><span className="text-[11px] text-[var(--dl-ink-3)]">tap to link</span></div>
              <div className="mt-2.5 flex flex-wrap gap-2">{GOAL_HABITS.map(([id, label]) => { const linked = goal.habits?.includes(id) ?? false; return <button key={id} onClick={() => onToggleHabit(id)} className="rounded-full border px-3 py-2 text-xs font-semibold transition-colors" style={linked ? { color: "white", background: toneInk(goal.tone), borderColor: toneInk(goal.tone) } : { color: "var(--dl-ink-2)", background: "white", borderColor: "var(--dl-line)" }}>{label}</button>; })}</div>
              <p className="mt-2 text-[11px] leading-relaxed text-[var(--dl-ink-3)]">Link a habit to see how your days move this goal.</p>
            </section>

            <label className="block"><span className="dl-eyebrow">Notes</span><textarea value={goal.notes ?? ""} onChange={(event) => onPatch({ notes: event.target.value })} placeholder="Add notes for this goal..." className="dl-input mt-1.5 min-h-24 w-full resize-y py-2.5" /></label>
            <button onClick={onDelete} className="inline-flex items-center gap-2 text-sm font-semibold text-rose-600 hover:text-rose-700"><Trash2 className="h-4 w-4" /> Delete goal</button>
          </div>
        </motion.aside>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}

function NewGoalSideCard({
  name,
  why,
  firstStep,
  target,
  pace,
  onNameChange,
  onWhyChange,
  onFirstStepChange,
  onTargetChange,
  onPaceChange,
  onSubmit,
  onClose,
}: {
  name: string;
  why: string;
  firstStep: string;
  target: string;
  pace: string;
  onNameChange: (value: string) => void;
  onWhyChange: (value: string) => void;
  onFirstStepChange: (value: string) => void;
  onTargetChange: (value: string) => void;
  onPaceChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      <motion.div className="fixed inset-0 z-[70] flex justify-end bg-[#0e1530]/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
        <motion.aside role="dialog" aria-modal="true" aria-label="Create a goal" initial={{ x: 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 36, opacity: 0 }} transition={{ type: "spring", stiffness: 360, damping: 34 }} onClick={(event) => event.stopPropagation()} className="dl-scroll flex h-full w-full max-w-[480px] flex-col overflow-y-auto bg-white shadow-2xl sm:m-3 sm:h-[calc(100%-24px)] sm:rounded-[28px]">
          <header className="flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6" style={{ borderColor: "var(--dl-line)" }}>
            <div><p className="dl-eyebrow">Plans</p><h2 className="dl-display mt-1 text-[28px]">New goal</h2><p className="mt-1 text-xs text-[var(--dl-ink-3)]">Start with one small step. You can add more milestones later.</p></div>
            <button onClick={onClose} aria-label="Close new goal" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--dl-surface-2)] hover:bg-slate-200"><X className="h-4 w-4" /></button>
          </header>
          <form onSubmit={onSubmit} className="space-y-5 p-5 sm:p-6">
            <label className="block"><span className="dl-eyebrow">Goal</span><input autoFocus required value={name} onChange={(event) => onNameChange(event.target.value)} placeholder="What do you want to achieve?" className="dl-input mt-1.5 h-11 w-full" /></label>
            <label className="block"><span className="dl-eyebrow">Why</span><input value={why} onChange={(event) => onWhyChange(event.target.value)} placeholder="Why does this matter to you?" className="dl-input mt-1.5 h-10 w-full" /></label>
            <label className="block"><span className="dl-eyebrow">First small step</span><input value={firstStep} onChange={(event) => onFirstStepChange(event.target.value)} placeholder="A first action you can take" className="dl-input mt-1.5 h-10 w-full" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="dl-eyebrow">Target</span><input type="date" value={target} onChange={(event) => onTargetChange(event.target.value)} className="dl-input mt-1.5 h-10 w-full min-w-0 px-2" /></label>
              <label className="block"><span className="dl-eyebrow">Pace</span><input value={pace} onChange={(event) => onPaceChange(event.target.value)} placeholder="— per milestone" className="dl-input mt-1.5 h-10 w-full min-w-0" /></label>
            </div>
            <div className="flex justify-end gap-2 border-t pt-4" style={{ borderColor: "var(--dl-line)" }}>
              <button type="button" onClick={onClose} className="dl-btn dl-btn-ghost h-10 px-4 text-xs">Cancel</button>
              <button type="submit" disabled={!name.trim()} className="dl-btn dl-btn-primary h-10 px-4 text-xs disabled:opacity-40">Create goal</button>
            </div>
          </form>
        </motion.aside>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}

/* ============================================================================
 * MountainRoad (Exact reference SVG with path-anchored flags & climber)
 * ========================================================================== */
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
  const pathRef = useRef<SVGPathElement | null>(null);
  const [flagPoints, setFlagPoints] = useState<{ x: number; y: number }[]>([]);
  const [climberPos, setClimberPos] = useState<{ x: number; y: number }>({ x: 450, y: 300 });

  const overall = Math.round(
    (goals.reduce((sum, goal) => sum + progress(goal), 0) / Math.max(1, goals.length)) * 100,
  );

  useEffect(() => {
    const el = pathRef.current;
    if (!el) return;
    const totalLen = el.getTotalLength();

    // Evenly distribute all goals along the path so 5+ goals never stack
    const count = goals.length;
    const pts = goals.map((_, i) => {
      const t = count === 1 ? 0.5 : 0.19 + (i / (count - 1)) * 0.65;
      const p = el.getPointAtLength(totalLen * t);
      return { x: p.x, y: p.y };
    });
    setFlagPoints(pts);

    const climberT = 0.08 + (overall / 100) * 0.84;
    const cp = el.getPointAtLength(totalLen * climberT);
    setClimberPos({ x: cp.x, y: cp.y });
  }, [goals.length, overall]);

  return (
    <div className="relative lg:h-full">
      <svg
        viewBox="70 0 770 460"
        preserveAspectRatio="xMidYMax slice"
        className="block h-auto w-full sm:h-[380px] lg:h-full lg:min-h-[420px]"
        aria-label="Goals mountain"
      >
        <defs>
          <linearGradient id="plSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7db4e3" />
            <stop offset="60%" stopColor="#b8d8f0" />
            <stop offset="100%" stopColor="#eaf4fb" />
          </linearGradient>
          <linearGradient id="plRock" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8fa6c9" />
            <stop offset="100%" stopColor="#5d6f99" />
          </linearGradient>
          <radialGradient id="plGlow">
            <stop offset="0%" stopColor="#fff4c2" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#fff4c2" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1000" height="460" fill="url(#plSky)" />
        <circle cx="880" cy="90" r="150" fill="url(#plGlow)" />
        <circle cx="880" cy="90" r="40" fill="#ffe08a" />

        {/* Drifting clouds */}
        <g className="pl-drift" style={{ animationDuration: "90s", animationDelay: "-20s" }}>
          <g transform="translate(0 70) scale(0.8)" fill="#fff" opacity="0.9">
            <ellipse cx="0" cy="22" rx="70" ry="20" />
            <circle cx="-28" cy="10" r="26" />
            <circle cx="10" cy="0" r="34" />
            <circle cx="42" cy="14" r="22" />
          </g>
        </g>
        <g className="pl-drift" style={{ animationDuration: "120s", animationDelay: "-70s" }}>
          <g transform="translate(0 150) scale(0.6)" fill="#fff" opacity="0.9">
            <ellipse cx="0" cy="22" rx="70" ry="20" />
            <circle cx="-28" cy="10" r="26" />
            <circle cx="10" cy="0" r="34" />
            <circle cx="42" cy="14" r="22" />
          </g>
        </g>

        {/* Mountains & Hills */}
        <path
          d="M0 330 L120 250 L210 300 L330 210 L430 290 L520 240 L600 300 L1000 280 L1000 460 L0 460 Z"
          fill="#a9c6d6"
        />
        <path
          d="M40 460 L330 300 L480 210 L600 140 L735 62 L820 140 L900 220 L1000 280 L1000 460 Z"
          fill="url(#plRock)"
        />
        <path
          d="M735 62 L690 110 L712 104 L726 122 L746 100 L770 116 L780 98 Z"
          fill="#ffffff"
        />
        <path d="M600 140 L735 62 L700 140 L640 200 Z" fill="#ffffff" opacity="0.12" />
        <path
          d="M0 400 C 160 360, 280 380, 420 400 S 760 380, 1000 410 L1000 460 L0 460 Z"
          fill="#7fb07d"
        />
        <path
          d="M0 430 C 200 410, 420 440, 640 430 S 900 420, 1000 440 L1000 460 L0 460 Z"
          fill="#6aa36d"
        />

        {/* Swaying Trees */}
        <g className="pl-sway" style={{ animationDelay: "0s" }}>
          <rect x="38" y="414" width="4" height="10" fill="#3b4466" />
          <path d="M40 380 L56 420 L24 420 Z" fill="#5d9a64" />
        </g>
        <g className="pl-sway" style={{ animationDelay: "0.4s" }}>
          <rect x="878" y="412" width="4" height="10" fill="#3b4466" />
          <path d="M880 374 L897.6 418 L862.4 418 Z" fill="#4e8a5a" />
        </g>
        <g className="pl-sway" style={{ animationDelay: "0.8s" }}>
          <rect x="928" y="418" width="4" height="10" fill="#3b4466" />
          <path d="M930 390 L943.6 424 L916.4 424 Z" fill="#5d9a64" />
        </g>
        <g className="pl-sway" style={{ animationDelay: "1.2s" }}>
          <rect x="958" y="410" width="4" height="10" fill="#3b4466" />
          <path d="M960 366 L980 416 L940 416 Z" fill="#4e8a5a" />
        </g>

        {/* Basecamp House */}
        <g>
          <rect x="92" y="392" width="40" height="30" rx="1.5" fill="#fff" />
          <path d="M88 392 L112 374 L136 392 Z" fill="#e5486a" />
          <rect x="106" y="404" width="10" height="18" fill="#5869c9" />
        </g>

        {/* Winding Trail */}
        <path
          ref={pathRef}
          d={ROAD_PATH}
          fill="none"
          stroke="#e6ebf7"
          strokeWidth="9"
          strokeLinecap="round"
          opacity="0.8"
        />
        <path
          d={ROAD_PATH}
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeDasharray="6 8"
          strokeLinecap="round"
        />

        {/* Summit Flag */}
        <g>
          <path d="M735 62 L735 22" stroke="#3b4466" strokeWidth="2.5" />
          <path className="pl-cloth" d="M735 22 L768 30 L735 38 Z" fill="#ffc53d" />
          <text
            x="727"
            y="34"
            textAnchor="end"
            className="max-sm:hidden"
            fontSize="13"
            fontWeight="700"
            fill="#0e1530"
            style={{ fontFamily: "var(--font-dl)" }}
          >
            {year}
          </text>
        </g>

        {/* Goal Flags pinned along the trail */}
        {goals.map((goal, index) => {
          const fallback = [
            { x: 222, y: 386 },
            { x: 387, y: 342 },
            { x: 508, y: 251 },
            { x: 630, y: 185 },
          ][index % 4];
          const pt = flagPoints[index] ?? fallback;
          const active = goal.id === selectedId;
          const ink = toneInk(goal.tone);
          const label = `${percent(goal)}% · ${goal.short ?? goal.name}`;
          const pillW = Math.max(96, label.length * 6.8 + 20);

          return (
            <g
              key={goal.id}
              className="pl-flag"
              role="button"
              tabIndex={0}
              aria-label={`${goal.name}, ${percent(goal)}% done`}
              onClick={() => onSelect(goal.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(goal.id);
                }
              }}
              style={{ transform: active ? "translateY(-4px)" : undefined }}
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={active ? 9 : 6}
                fill="#fff"
                stroke={ink}
                strokeWidth="3"
              />
              <path
                d={`M${pt.x} ${pt.y - 6} L${pt.x} ${pt.y - 52}`}
                stroke="#3b4466"
                strokeWidth="2.5"
              />
              <path
                className="pl-cloth"
                d={`M${pt.x} ${pt.y - 52} L${pt.x + 38} ${pt.y - 43} L${pt.x} ${pt.y - 34} Z`}
                fill={ink}
              />
              <g transform={`translate(${pt.x + 12} ${pt.y - 76})`} className="max-sm:hidden">
                <rect
                  x="-14"
                  y="-14"
                  width={pillW}
                  height="24"
                  rx="12"
                  fill="#ffffff"
                  opacity={active ? 1 : 0.9}
                />
                <text
                  x="-4"
                  y="2.5"
                  fontSize="12"
                  fontWeight="600"
                  fill="#0e1530"
                  style={{ fontFamily: "var(--font-dl)" }}
                >
                  {label}
                </text>
              </g>
            </g>
          );
        })}

        {/* Animated Climber */}
        <g
          style={{
            transform: `translate(${climberPos.x}px, ${climberPos.y}px)`,
            transition: "transform 1.1s cubic-bezier(0.34, 1.4, 0.64, 1)",
          }}
        >
          <g className="pl-climber">
            <path
              d="M-2 -14 L-6 -2 M2 -14 L6 -2"
              stroke="#0e1530"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <rect x="-9" y="-30" width="9" height="13" rx="3" fill="#ffc53d" />
            <path d="M0 -30 L0 -14" stroke="#e5486a" strokeWidth="8" strokeLinecap="round" />
            <path
              d="M2 -26 L11 -18 L12 -4"
              stroke="#3b4466"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="1" cy="-37" r="6" fill="#f3c7a6" />
            <path d="M-5 -39 C -4 -47, 7 -47, 7 -39 Z" fill="#3451e8" />
          </g>
        </g>
      </svg>

      <div className="pointer-events-none absolute top-0 left-0 p-5 sm:p-7">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold backdrop-blur">
          <Mountain className="h-3.5 w-3.5" /> {overall}% of the way up
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * MonthlyChart (Exact 640x330 SVG with bars, area fill, running-total line)
 * ========================================================================== */
function MonthlyChart({ values }: { values: number[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const safeValues = values.length ? values : Array(12).fill(0);
  const count = safeValues.length;
  const currentMonth = new Date().getMonth();

  const cumulative = safeValues.reduce<number[]>((acc, v) => {
    acc.push((acc[acc.length - 1] ?? 0) + v);
    return acc;
  }, []);

  const maxBar = Math.max(1, ...safeValues);
  const maxCum = Math.max(1, cumulative[cumulative.length - 1] ?? 1);
  const midLabel = Math.round(maxBar / 2);

  const left = 30;
  const right = 628;
  const top = 18;
  const bottom = 302;
  const chartH = bottom - top;
  const slotW = (right - left) / count;
  const barW = Math.min(28, slotW * 0.56);

  const points = safeValues.map((val, i) => {
    const cx = left + (i + 0.5) * slotW;
    const barH = (val / maxBar) * chartH;
    const barY = bottom - barH;
    const lineY = bottom - (cumulative[i] / maxCum) * chartH;
    const month = new Date(2026, i, 1).toLocaleDateString("en", { month: "short" });
    return { val, cum: cumulative[i], cx, barH, barY, lineY, month };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.cx} ${p.lineY}`)
    .join(" ");
  const areaPath = `${linePath} L${points[points.length - 1].cx} ${bottom} L${points[0].cx} ${bottom} Z`;

  return (
    <div className="relative mt-auto pt-2">
      <svg
        viewBox="0 0 640 330"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label="Milestones ticked per month"
      >
        <defs>
          <linearGradient id="mcBar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9a7dff" />
            <stop offset="100%" stopColor="#6a4ae8" />
          </linearGradient>
          <linearGradient id="mcNow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff8fa6" />
            <stop offset="100%" stopColor="#e5486a" />
          </linearGradient>
          <linearGradient id="mcArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3451e8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#3451e8" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {[
          { y: bottom, label: "0" },
          { y: top + chartH / 2, label: String(midLabel) },
          { y: top, label: String(maxBar) },
        ].map((g) => (
          <g key={g.y}>
            <line x1={left} x2={right} y1={g.y} y2={g.y} stroke="var(--dl-track)" />
            <text x="22" y={g.y + 4} fontSize="10" textAnchor="end" fill="var(--dl-ink-3)">
              {g.label}
            </text>
          </g>
        ))}

        {/* Cumulative Area */}
        <path d={areaPath} fill="url(#mcArea)" />

        {/* Monthly Bars */}
        {points.map((p, i) => {
          const isNow = i === currentMonth;
          return (
            <rect
              key={p.month}
              x={p.cx - barW / 2}
              y={p.barY}
              width={barW}
              height={Math.max(0, p.barH)}
              rx="6"
              fill={isNow ? "url(#mcNow)" : "url(#mcBar)"}
              opacity={hovered === null || hovered === i ? 1 : 0.65}
              style={{ transition: "opacity 0.15s ease" }}
            />
          );
        })}

        {/* Running Total Line */}
        <path
          d={linePath}
          fill="none"
          stroke="#3451e8"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Line Dots */}
        {points.map((p, i) => (
          <circle
            key={p.month}
            cx={p.cx}
            cy={p.lineY}
            r={hovered === i ? 5 : 3}
            fill="var(--dl-surface)"
            stroke="#3451e8"
            strokeWidth="2"
            style={{ transition: "r 0.2s" }}
          />
        ))}

        {/* X-Axis Month Labels */}
        {points.map((p, i) => {
          const isNow = i === currentMonth;
          return (
            <text
              key={p.month}
              x={p.cx}
              y="322"
              fontSize="10.5"
              textAnchor="middle"
              fill={isNow ? "#e5486a" : "var(--dl-ink-3)"}
              fontWeight={isNow ? "700" : "500"}
            >
              {p.month}
            </text>
          );
        })}

        {/* Hover Tooltip */}
        {hovered !== null && points[hovered] && (
          <g
            transform={`translate(${Math.min(540, Math.max(40, points[hovered].cx - 46))} ${Math.max(
              0,
              points[hovered].lineY - 36,
            )})`}
            pointerEvents="none"
          >
            <rect width="92" height="24" rx="8" fill="#0e1530" opacity="0.92" />
            <text
              x="46"
              y="15.5"
              fontSize="10.5"
              fontWeight="600"
              textAnchor="middle"
              fill="#ffffff"
            >
              {points[hovered].month}: +{points[hovered].val} ({points[hovered].cum})
            </text>
          </g>
        )}

        {/* Transparent Hover Hitboxes */}
        {points.map((p, i) => (
          <rect
            key={p.month}
            x={left + i * slotW}
            y={top}
            width={slotW}
            height={304}
            fill="transparent"
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          />
        ))}
      </svg>
    </div>
  );
}

/* ============================================================================
 * TripsPanel & Illustrated Postcard TripCard
 * ========================================================================== */
function TripsPanel({
  trips,
  onTogglePack,
  onAddPackItem,
  onAddTrip,
}: {
  trips: Trip[];
  onTogglePack: (tripId: string, itemIndex: number) => void;
  onAddPackItem: (tripId: string, text: string) => void;
  onAddTrip: (draft: { name: string; date: string; place: string; scene: Trip["scene"] }) => void;
}) {
  const [addingTrip, setAddingTrip] = useState(false);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [place, setPlace] = useState("");
  const [scene, setScene] = useState<Trip["scene"]>("city");

  const submitTrip = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanPlace = place.trim();
    if (!cleanName || !cleanPlace || !date) return;
    onAddTrip({ name: cleanName, date, place: cleanPlace, scene });
    setName("");
    setDate("");
    setPlace("");
    setScene("city");
    setAddingTrip(false);
  };

  return (
    <section className="dl-card p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start gap-3">
        <span
          className="dl-wiggle flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
          style={{ background: "var(--dl-soft-sky, #e8f5ff)", color: "var(--dl-sky, #0284c7)" }}
        >
          <Plane className="h-[18px] w-[18px]" strokeWidth={2.1} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="dl-display truncate text-[22px] leading-[1.1] text-[var(--dl-ink)]">
            Trips &amp; events
          </h2>
          <p className="mt-0.5 truncate text-[13px] text-[var(--dl-ink-2)]">
            Tap a postcard to flip it to the packing list
          </p>
        </div>
        <button type="button" onClick={() => setAddingTrip((value) => !value)} className="dl-btn dl-btn-primary h-9 px-3 text-xs">
          {addingTrip ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {addingTrip ? "Cancel" : "Add trip"}
        </button>
      </div>

      {addingTrip && (
        <form onSubmit={submitTrip} className="mb-5 grid gap-3 rounded-2xl border p-4 sm:grid-cols-2" style={{ borderColor: "var(--dl-line)" }}>
          <label className="grid gap-1 text-xs font-semibold text-[var(--dl-ink-2)]">
            Trip or event name
            <input className="dl-input h-10" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Weekend in Goa" required maxLength={80} />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[var(--dl-ink-2)]">
            Date
            <input className="dl-input h-10" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[var(--dl-ink-2)]">
            Place
            <input className="dl-input h-10" value={place} onChange={(event) => setPlace(event.target.value)} placeholder="City or venue" required maxLength={80} />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[var(--dl-ink-2)]">
            Scene
            <select className="dl-input dl-select h-10" value={scene} onChange={(event) => setScene(event.target.value as Trip["scene"])}>
              <option value="city">City</option>
              <option value="beach">Beach</option>
              <option value="race">Race</option>
            </select>
          </label>
          <div className="flex justify-end sm:col-span-2">
            <button type="submit" className="dl-btn dl-btn-primary h-10 px-4 text-xs" disabled={!name.trim() || !date || !place.trim()}>
              <Plus className="h-3.5 w-3.5" /> Save trip
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {trips.length ? (
          trips.map((trip) => (
            <TripCard key={trip.id} trip={trip} onTogglePack={onTogglePack} onAddPackItem={onAddPackItem} />
          ))
        ) : (
          <p className="rounded-2xl bg-[var(--dl-surface-2)] p-5 text-sm text-[var(--dl-ink-3)] sm:col-span-2 lg:col-span-3">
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
  onAddPackItem,
}: {
  trip: Trip;
  onTogglePack: (tripId: string, itemIndex: number) => void;
  onAddPackItem: (tripId: string, text: string) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const [packDraft, setPackDraft] = useState("");
  const days = tripDays(trip);
  const parsedDate = parseTripDate(trip.date);
  const monthLabel = parsedDate
    ? parsedDate.toLocaleDateString("en", { month: "short" }).toUpperCase()
    : "TBD";
  const fullDate = parsedDate
    ? parsedDate.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })
    : trip.date;
  const packedCount = trip.list.filter((item) => item.done).length;

  const stampColor =
    trip.scene === "beach" ? "#4b7bec" : trip.scene === "city" ? "#d65a8a" : "#2f855a";

  if (flipped) {
    return (
      <div
        className="flex h-[290px] flex-col overflow-hidden rounded-[22px] border bg-white p-4 shadow-md"
        style={{ borderColor: "var(--dl-line)" }}
      >
        <div
          className="flex items-center justify-between gap-2 border-b pb-2.5"
          style={{ borderColor: "var(--dl-line)" }}
        >
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-[var(--dl-ink)]">{trip.name}</p>
            <p className="text-[11.5px] text-[var(--dl-ink-3)]">
              {packedCount} of {trip.list.length} packed
            </p>
          </div>
          <button
            onClick={() => setFlipped(false)}
            className="dl-chip h-7 gap-1 px-2.5 text-[11px]"
            style={{
              background: "var(--dl-surface-2)",
              color: "var(--dl-ink-2)",
              border: "1px solid var(--dl-line)",
            }}
          >
            <RotateCw className="h-3 w-3" /> Postcard
          </button>
        </div>

        <div className="mt-2.5 flex-1 space-y-1 overflow-y-auto pr-1">
          {trip.list.length ? (
            trip.list.map((item, idx) => (
              <div
                key={idx}
                onClick={() => onTogglePack(trip.id, idx)}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-[13px] hover:bg-[var(--dl-surface-2)]"
              >
                <button
                  type="button"
                  className="dl-check rounded-full"
                  data-on={item.done ? "true" : "false"}
                  aria-label={item.done ? "Unpack item" : "Pack item"}
                >
                  {item.done && <Check className="h-3 w-3" strokeWidth={3} />}
                </button>
                <span className={item.done ? "text-[var(--dl-ink-3)] line-through" : ""}>
                  {getPackLabel(item)}
                </span>
              </div>
            ))
          ) : (
            <p className="py-8 text-center text-xs text-[var(--dl-ink-3)]">
              No packing items yet.
            </p>
          )}
        </div>
        <form
          className="mt-2 flex gap-2 border-t pt-2"
          style={{ borderColor: "var(--dl-line)" }}
          onSubmit={(event) => {
            event.preventDefault();
            const text = packDraft.trim();
            if (!text) return;
            onAddPackItem(trip.id, text);
            setPackDraft("");
          }}
        >
          <input
            className="dl-input h-9 min-w-0 flex-1 text-xs"
            value={packDraft}
            onChange={(event) => setPackDraft(event.target.value)}
            placeholder="Add packing item"
            aria-label={`Add packing item for ${trip.name}`}
            maxLength={80}
          />
          <button type="submit" className="dl-btn dl-btn-primary h-9 px-3 text-xs" disabled={!packDraft.trim()}>
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>
      </div>
    );
  }

  return (
    <button
      onClick={() => setFlipped(true)}
      className="group relative h-[250px] w-full overflow-hidden rounded-[22px] text-left text-white shadow-md transition-transform duration-200 hover:-translate-y-1"
    >
      {/* Illustrated SVG Scene matching screenshot */}
      <PostcardScene scene={trip.scene} />

      {/* Top-left place badge */}
      <span className="absolute top-3.5 left-3.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-slate-800 shadow-xs">
        {trip.place}
      </span>

      {/* Top-right postage stamp */}
      <span
        className="absolute top-3.5 right-3.5 flex rotate-6 flex-col items-center justify-center rounded-[4px] border-[1.5px] border-dashed bg-white/90 px-2 py-1.5 text-[10px] leading-tight font-bold shadow-xs"
        style={{ borderColor: stampColor, color: stampColor }}
      >
        <Plane className="mb-0.5 h-3 w-3" />
        {monthLabel}
      </span>

      {/* Bottom text overlay */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/50 via-black/20 to-transparent p-4 pt-14">
        <div className="flex items-end justify-between gap-2">
          <div>
            <span className="dl-display block text-[42px] leading-[0.95] font-normal">
              {days}
              <small className="ml-1 text-[16px] font-normal opacity-90">days</small>
            </span>
            <span className="mt-1 block text-[14px] font-semibold">{trip.name}</span>
          </div>
          <span className="text-[11px] font-medium opacity-85">{fullDate}</span>
        </div>
      </div>
    </button>
  );
}

function PostcardScene({ scene }: { scene: Trip["scene"] }) {
  if (scene === "beach") {
    return (
      <svg
        viewBox="0 0 340 250"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pcBeachSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f6b08a" />
            <stop offset="55%" stopColor="#fde1c2" />
            <stop offset="100%" stopColor="#fbe8d3" />
          </linearGradient>
          <linearGradient id="pcBeachSea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#72c7e6" />
            <stop offset="100%" stopColor="#5ab2d8" />
          </linearGradient>
          <linearGradient id="pcBeachSand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e5c89f" />
            <stop offset="100%" stopColor="#947f63" />
          </linearGradient>
        </defs>
        <rect width="340" height="145" fill="url(#pcBeachSky)" />
        <circle cx="290" cy="118" r="44" fill="#fff2b2" opacity="0.9" />
        <rect y="142" width="340" height="48" fill="url(#pcBeachSea)" />
        {/* Sailboat */}
        <path d="M242 164 L242 140 L260 162 Z" fill="#ffffff" />
        <path d="M230 165 L264 165 L258 172 L235 172 Z" fill="#e6f2fa" />
        {/* Sand */}
        <path d="M0 178 Q120 170 340 186 L340 250 L0 250 Z" fill="url(#pcBeachSand)" />
        {/* Palm Tree */}
        <path
          d="M22 224 Q20 164 46 114"
          fill="none"
          stroke="#6b4b3e"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <g fill="#2e8b57">
          <path d="M46 114 Q12 104 -4 126 Q22 118 46 118 Z" />
          <path d="M46 114 Q62 78 86 74 Q64 94 50 116 Z" />
          <path d="M46 114 Q86 100 114 118 Q82 114 48 118 Z" />
          <path d="M46 114 Q18 128 8 154 Q30 132 48 118 Z" />
        </g>
      </svg>
    );
  }

  if (scene === "city") {
    return (
      <svg
        viewBox="0 0 340 250"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pcCitySky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f78ec4" />
            <stop offset="65%" stopColor="#fad0e6" />
            <stop offset="100%" stopColor="#fde6f1" />
          </linearGradient>
          <linearGradient id="pcCityLake" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6a9ec4" />
            <stop offset="100%" stopColor="#466985" />
          </linearGradient>
        </defs>
        <rect width="340" height="175" fill="url(#pcCitySky)" />
        <circle cx="44" cy="76" r="28" fill="#fff7b8" opacity="0.95" />
        {/* Palace Silhouette */}
        <g fill="#ffffff">
          <rect x="112" y="114" width="218" height="62" rx="2" />
          <path d="M132 114 Q132 82 154 82 Q176 82 176 114 Z" />
          <path d="M262 114 Q262 82 284 82 Q306 82 306 114 Z" />
          <path d="M188 114 Q188 94 218 94 Q248 94 248 114 Z" />
        </g>
        {/* Palace Arches */}
        <g fill="#f0b6d1">
          {[126, 152, 178, 204, 230, 256, 282, 306].map((x) => (
            <path key={x} d={`M${x} 174 V146 Q${x + 6} 138 ${x + 12} 146 V174 Z`} />
          ))}
        </g>
        {/* Lake & Reflection */}
        <rect y="172" width="340" height="78" fill="url(#pcCityLake)" />
        <rect x="122" y="182" width="196" height="4" rx="2" fill="#ffffff" opacity="0.25" />
        <rect x="148" y="194" width="144" height="3" rx="1.5" fill="#ffffff" opacity="0.18" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 340 250"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pcRaceSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#77dfb9" />
          <stop offset="100%" stopColor="#cbf3df" />
        </linearGradient>
        <linearGradient id="pcRaceGrass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8db179" />
          <stop offset="100%" stopColor="#4e6a4a" />
        </linearGradient>
        <linearGradient id="pcRaceRoad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#dce2e6" />
          <stop offset="100%" stopColor="#828e96" />
        </linearGradient>
      </defs>
      <rect width="340" height="155" fill="url(#pcRaceSky)" />
      <path d="M0 146 Q170 138 340 144 L340 250 L0 250 Z" fill="url(#pcRaceGrass)" />
      {/* Perspective Track */}
      <path d="M220 166 L260 166 L216 250 L118 250 Z" fill="url(#pcRaceRoad)" />
      {/* Finish Gate */}
      <rect x="198" y="102" width="4" height="66" fill="#23313f" />
      <rect x="284" y="102" width="4" height="66" fill="#23313f" />
      <rect x="192" y="96" width="102" height="22" rx="4" fill="#349482" />
      <text
        x="243"
        y="111"
        fontSize="11"
        fontWeight="700"
        letterSpacing="1.5"
        textAnchor="middle"
        fill="#ffffff"
      >
        FINISH
      </text>
      {/* Course Flags */}
      <line x1="30" y1="126" x2="30" y2="160" stroke="#2d3748" strokeWidth="2" />
      <path d="M30 126 L54 132 L30 138 Z" fill="#e53e3e" />
      <line x1="330" y1="126" x2="330" y2="160" stroke="#2d3748" strokeWidth="2" />
      <path d="M330 126 L340 132 L330 138 Z" fill="#3182ce" />
    </svg>
  );
}

/* ============================================================================
 * WeekPanel & EmptyPlans
 * ========================================================================== */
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
    <section className="dl-card p-6">
      <h2 className="dl-display text-2xl">This week</h2>
      <p className="mt-1 text-sm text-[var(--dl-ink-2)]">
        A few small steps make the bigger plans move.
      </p>
      {nextSteps.length ? (
        <div className="mt-5 divide-y" style={{ borderColor: "var(--dl-line)" }}>
          {nextSteps.map(({ goal, milestone }) => (
            <div
              key={milestone.id}
              onClick={() => onToggleMilestone(goal.id, milestone.id)}
              className="flex cursor-pointer items-center gap-3 py-3"
              style={{ borderColor: "var(--dl-line)" }}
            >
              <button
                type="button"
                className="dl-check rounded-full"
                data-on="false"
                aria-label="Mark done"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{milestone.title}</p>
                <p className="text-[12px] text-[var(--dl-ink-3)]">{goal.name}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-8 rounded-2xl bg-[var(--dl-surface-2)] p-5 text-sm text-[var(--dl-ink-3)]">
          No plan items this week yet.
        </p>
      )}
    </section>
  );
}

function EmptyPlans({ onAdd, label }: { onAdd: () => void; label: string }) {
  return (
    <button
      onClick={onAdd}
      className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed p-5 text-sm font-semibold text-[var(--dl-primary)]"
      style={{ borderColor: "var(--dl-line)" }}
    >
      <Plus className="h-4 w-4" /> {label}
      <ChevronRight className="h-4 w-4" />
    </button>
  );
}
