"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  Droplets,
  Footprints,
  Moon,
  Plus,
  Utensils,
  Dumbbell,
  ShoppingBasket,
  Undo2,
  Timer,
  Sun,
  BedDouble,
} from "lucide-react";
import { formatLitres, healthStore, normalizeWater, waterForToday, stepsForToday, PLATE_GOAL, sleepHours, WATER_BOTTLE_ML, WATER_GOAL_ML, type HealthState } from "./data/health";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const groceries = [
  "Avocados", "Black beans", "Broccoli", "Carrots", "Chickpeas", "Coconut milk",
  "Courgette", "Lemons", "Onions", "Parmesan", "Pasta", "Peas", "Potatoes",
  "Red lentils", "Rice", "Salmon", "Spinach", "Tomatoes", "Tortillas",
];
const tones = ["#0e9f6e", "#e5486a", "#f5a700", "#7c5cff"];

export default function HealthPage() {
  const [health, setHealth] = useState<HealthState>(() => healthStore.get());

  useEffect(() => {
    const checkNewDay = () => {
      const current = healthStore.get();
      const water = waterForToday(current.water);
      const steps = stepsForToday(current.steps);
      if (water.date !== current.water.date || steps.date !== current.steps.date) {
        healthStore.update((s) => ({ ...s, water, steps }));
        setHealth(healthStore.get());
      }
    };
    const timer = window.setInterval(checkNewDay, 60_000);
    const onFocus = () => checkNewDay();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const update = (fn: (s: HealthState) => HealthState) =>
    healthStore.update((s) => {
      const next = fn(s);
      queueMicrotask(() => setHealth(next));
      return next;
    });

  const dailyWaterGoal = WATER_GOAL_ML;
  const workoutTotal = Math.max(1, health.workout.exercises.reduce((n, e) => n + e.sets, 0));
  const workoutDone = health.workout.exercises.reduce((n, e) => n + Math.min(e.done, e.sets), 0);
  const plateTotal = Object.values(health.plate).reduce((a, b) => a + b, 0);
  const waterPct = Math.min(100, (health.water.ml / dailyWaterGoal) * 100);
  const stepsPct = Math.min(100, (health.steps.today / Math.max(1, health.steps.goal)) * 100);
  const gymPct = Math.min(100, (workoutDone / workoutTotal) * 100);
  const sleepValue = sleepHours(health.sleep.bed, health.sleep.wake);
  const sleepPct = Math.min(100, (sleepValue / 8) * 100);
  const ringAverage = Math.round((waterPct + stepsPct + gymPct + sleepPct) / 4);
  const todayIndex = (new Date().getDay() + 6) % 7;
  const sleepHistory = (health.sleep as HealthState["sleep"] & { week?: number[] }).week ?? [];
  const boughtCount = health.bought.length;

  const addWater = (amount: number) =>
    update((s) => {
      const water = normalizeWater(s.water);
      const now = new Date();
      const todayWater = waterForToday(water, now);
      return { ...s, water: { ...todayWater, ml: Math.min(todayWater.goalMl + todayWater.bottleMl, todayWater.ml + amount), last: now.getHours() * 60 + now.getMinutes() } };
    });

  const setWater = (ml: number) =>
    update((s) => ({ ...s, water: { ...waterForToday(s.water), ml } }));

  const logWalk = () =>
    update((s) => {
      const steps = stepsForToday(s.steps);
      return {
        ...s,
        steps: {
          ...steps,
          today: steps.today + 1000,
          week: Array.from({ length: 7 }, (_, i) => (steps.week[i] ?? 0) + (i === todayIndex ? 1000 : 0)),
        },
      };
    });

  const toggleSet = (exerciseId: HealthState["workout"]["exercises"][number]["id"], setIndex: number, currentDone: number) =>
    update((s) => ({
      ...s,
      workout: {
        ...s.workout,
        exercises: s.workout.exercises.map((exercise) =>
          exercise.id === exerciseId
            ? { ...exercise, done: setIndex < currentDone ? setIndex : setIndex + 1 }
            : exercise,
        ),
      },
    }));

  const toggleGrocery = (item: string) =>
    update((s) => ({
      ...s,
      bought: s.bought.includes(item)
        ? s.bought.filter((x) => x !== item)
        : [...s.bought, item],
    }));

  const logMealItems = (items: string[]) =>
    update((s) => ({
      ...s,
      bought: [...new Set([...s.bought, ...items])],
    }));

  const setSleepTime = (field: "bed" | "wake", value: string) => {
    const [hours, minutes] = value.split(":").map(Number);
    update((s) => ({ ...s, sleep: { ...s.sleep, [field]: hours * 60 + minutes } }));
  };

  const meals = health.meals.length
    ? health.meals
    : days.slice(0, 5).map((day, index) => ({ id: day, day: index, name: "No meal planned", items: [], on: false }));

  return (
    <div className="space-y-5 pb-8">
      {/* Page heading and daily progress */}
      <header className="flex flex-wrap items-end justify-between gap-6 py-4">
        <div className="min-w-0">
          <p className="dl-eyebrow text-[var(--dl-tone-green)]">HEALTH</p>
          <h1 className="dl-display mt-2 text-4xl leading-[1.08] sm:text-5xl">Look after you, today</h1>
          <p className="mt-3 max-w-2xl text-sm text-[var(--dl-ink-2)]">
            Water, a workout, a walk, a good night and a full plate. Every ring fills as you go.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <RingStat icon={<Droplets />} value={`${formatLitres(health.water.ml)}/${formatLitres(dailyWaterGoal)} L`} label="Water" percent={waterPct} tone="#2299dc" />
          <RingStat icon={<Footprints />} value={`${(health.steps.today / 1000).toFixed(1)}k`} label="Steps" percent={stepsPct} tone="#0e9f6e" />
          <RingStat icon={<Dumbbell />} value={`${workoutDone}/${workoutTotal}`} label="Gym" percent={gymPct} tone="#e5486a" />
          <RingStat icon={<Moon />} value={`${sleepValue}h`} label="Sleep" percent={sleepPct} tone="#7c5cff" />
          <div className="dl-card min-w-[104px] rounded-2xl px-4 py-2.5 text-center">
            <p className="dl-display text-3xl leading-none">{ringAverage}%</p>
            <p className="mt-1 text-[10px] text-[var(--dl-ink-3)]">of today&apos;s rings</p>
          </div>
        </div>
      </header>

      {/* Water and workout */}
      <div className="grid gap-5 xl:grid-cols-[minmax(280px,.8fr)_minmax(0,2fr)]">
        <section className="dl-card flex min-h-[620px] flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <Head icon={<Droplets />} tone="sky" title="Water" sub={`${formatLitres(health.water.ml)} L of ${formatLitres(dailyWaterGoal)} L`} />
            <button
              onClick={() => setWater(Math.max(0, health.water.ml - WATER_BOTTLE_ML))}
              disabled={health.water.ml <= 0}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--dl-border)] px-3 py-2 text-xs font-semibold text-[var(--dl-ink-2)] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo2 size={14} /> Undo 1 L
            </button>
          </div>

          <button
            onClick={() => addWater(WATER_BOTTLE_ML)}
            aria-label="Log a 1 litre bottle of water"
            className="group relative mx-auto my-auto flex w-full max-w-[240px] flex-col items-center rounded-3xl py-5 transition hover:-translate-y-1"
          >
            <span className="absolute right-0 top-1 rounded-full bg-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-sky-200 transition group-hover:bg-sky-600">
              Log a 1 L bottle
            </span>
            <WaterBottle percent={waterPct} ml={health.water.ml} />
          </button>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {Array.from({ length: dailyWaterGoal / 500 }, (_, i) => {
              const amount = (i + 1) * 500;
              return (
              <button
                key={i}
                onClick={() => setWater(amount)}
                aria-label={`Set water intake to ${formatLitres(amount)} litres`}
                title={`${formatLitres(amount)} L`}
                className={`h-5 w-8 rounded-full text-[8px] font-bold transition ${health.water.ml >= amount ? "bg-sky-500 text-white" : "bg-slate-100 text-slate-500 hover:bg-sky-100"}`}
              />
              );
            })}
          </div>
          <p className="mt-3 text-center text-xs text-[var(--dl-ink-3)]">
            {health.water.last > 0
              ? `Last bottle ${formatMinutes(health.water.last)} · tap the bottle to log 1 L`
              : "Tap the bottle whenever you finish 1 L"}
          </p>
          <div className="mt-5 border-t border-[var(--dl-border)] pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--dl-ink-2)]">Daily water log</p>
              <span className="text-[10px] text-[var(--dl-ink-3)]">Today · {formatLitres(health.water.ml)} L</span>
            </div>
            {health.water.history.length ? (
              <div className="mt-2 max-h-28 space-y-1 overflow-y-auto">
                {health.water.history.slice(0, 7).map((entry) => (
                  <div key={entry.date} className="flex justify-between text-xs text-[var(--dl-ink-3)]">
                    <span>{formatWaterDate(entry.date)}</span><span>{formatLitres(entry.ml)} L</span>
                  </div>
                ))}
              </div>
            ) : <p className="mt-2 text-[11px] text-[var(--dl-ink-3)]">Previous days will appear here.</p>}
          </div>
        </section>

        <section className="dl-card min-h-[620px] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <Head
              icon={<Dumbbell />}
              tone="rose"
              title={health.workout.name || "Gym"}
              sub={`${health.workout.name ? "Upper body + core" : "Add exercises to plan a workout"} · ${workoutDone} of ${workoutTotal} sets`}
            />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-[var(--dl-ink-2)]">
              <Timer size={13} /> 60 s rest after each set
            </span>
          </div>

          <div className="mt-6 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-rose-400 to-rose-500 transition-all" style={{ width: `${gymPct}%` }} />
          </div>

          {health.workout.exercises.length ? (
            <div className="mt-3 grid gap-5 xl:grid-cols-[minmax(0,1fr)_185px]">
              <div className="divide-y divide-[var(--dl-border)]">
                {health.workout.exercises.map((exercise, index) => (
                  <div key={exercise.id} className="flex min-h-[66px] items-center gap-3 py-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${exercise.done >= exercise.sets ? "bg-rose-100 text-rose-600" : numberTone(index)}`}>
                      {exercise.done >= exercise.sets ? <Check size={17} /> : index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-sm font-semibold ${exercise.done >= exercise.sets ? "text-[var(--dl-ink-3)] line-through" : "text-[var(--dl-ink)]"}`}>
                        {exercise.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--dl-ink-3)]">
                        {exercise.sets} × {exercise.reps} · {exercise.muscles.join(", ")}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      {Array.from({ length: exercise.sets }, (_, setIndex) => (
                        <button
                          key={setIndex}
                          onClick={() => toggleSet(exercise.id, setIndex, exercise.done)}
                          aria-label={`${exercise.name} set ${setIndex + 1}`}
                          className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-semibold transition ${setIndex < exercise.done
                              ? "border-rose-500 bg-rose-500 text-white"
                              : "border-slate-200 bg-white text-slate-400 hover:border-rose-300 hover:text-rose-500"
                            }`}
                        >
                          {setIndex < exercise.done ? <Check size={14} /> : setIndex + 1}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <MusclePanel />
            </div>
          ) : (
            <Empty text="No exercises planned yet. Use the + button to add a workout." />
          )}
        </section>
      </div>

      {/* Steps and sleep */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="dl-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <Head
              icon={<Footprints />}
              tone="green"
              title="Steps"
              sub={`${Math.max(0, health.steps.goal - health.steps.today).toLocaleString()} more to the lighthouse · ${health.steps.today.toLocaleString()} to your ${health.steps.goal.toLocaleString()} goal`}
            />
            <button onClick={logWalk} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--dl-border)] px-3 py-2 text-xs font-semibold transition hover:bg-slate-50">
              <Plus size={14} /> Log a walk
            </button>
          </div>

          <p className="dl-display mt-5 text-4xl tabular-nums">
            {health.steps.today.toLocaleString()} <span className="font-sans text-sm text-[var(--dl-ink-3)]">/ {health.steps.goal.toLocaleString()} steps</span>
          </p>
          <StepRoute />

          <div className="relative mt-7 flex h-44 items-end gap-2 border-b border-slate-100 pb-7">
            <div className="pointer-events-none absolute inset-x-0 top-[18%] border-t border-dashed border-emerald-600/40" />
            <span className="pointer-events-none absolute right-0 top-[11%] text-[10px] font-semibold text-emerald-700">Goal {Math.round(health.steps.goal / 1000)}k</span>
            {days.map((day, index) => {
              const value = health.steps.week[index] ?? (index === todayIndex ? health.steps.today : 0);
              const height = Math.max(3, Math.min(100, (value / Math.max(1, health.steps.goal)) * 100));
              return (
                <div key={day} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                  <div
                    className={`rounded-t-xl transition-all ${index === todayIndex ? "bg-emerald-500" : "bg-emerald-400/20"}`}
                    style={{ height: `${height}%` }}
                    title={`${value.toLocaleString()} steps`}
                  />
                  <span className={`mt-2 text-center text-[11px] ${index === todayIndex ? "font-semibold text-emerald-700" : "text-[var(--dl-ink-3)]"}`}>
                    {day}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="dl-card p-5 sm:p-6">
          <Head icon={<Moon />} tone="violet" title="Sleep" sub="Set tonight's sleep plan" />
          <SleepDial bed={health.sleep.bed} wake={health.sleep.wake} hours={sleepValue} />

          <div className="mt-4 grid grid-cols-2 gap-3">
            <TimeField label="Bedtime" icon={<BedDouble size={14} />} value={health.sleep.bed} onChange={(value) => setSleepTime("bed", value)} />
            <TimeField label="Wake time" icon={<Sun size={14} />} value={health.sleep.wake} onChange={(value) => setSleepTime("wake", value)} />
          </div>

          <div className="mt-5 overflow-hidden rounded-3xl bg-[#101d43] p-4 text-white">
            <div className="flex items-center justify-between text-[11px] text-white/75">
              <span>{sleepHistory.length ? "Last 7 nights" : "Your sleep window"}</span>
              <span>{sleepHistory.length ? `avg ${(sleepHistory.reduce((a, b) => a + b, 0) / sleepHistory.length).toFixed(1)}h` : "A consistent routine helps"}</span>
            </div>
            {sleepHistory.length >= 7 ? <SleepTrend values={sleepHistory.slice(-7)} /> : <NightSky hours={sleepValue} />}
          </div>
        </section>
      </div>

      {/* Plate and weekly meals */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className="dl-card p-5 sm:p-6">
          <Head icon={<Utensils />} tone="amber" title="Today's plate" sub={`${plateTotal} of 9 portions · tap a category to add one`} />
          <div className="mt-6 grid gap-5 sm:grid-cols-[minmax(150px,.9fr)_minmax(0,1.1fr)] sm:items-center">
            <PlateGraphic total={plateTotal} />
            <div className="grid grid-cols-2 gap-2.5">
              {(Object.keys(PLATE_GOAL) as (keyof typeof PLATE_GOAL)[]).map((category, index) => (
                <button
                  key={category}
                  onClick={() => update((s) => ({
                    ...s,
                    plate: { ...s.plate, [category]: Math.min(PLATE_GOAL[category], s.plate[category] + 1) },
                  }))}
                  className="rounded-2xl bg-slate-50 p-3 text-left transition hover:bg-slate-100"
                >
                  <span className="block truncate text-sm font-semibold capitalize">{category}</span>
                  <span className="mt-1 block text-xs text-[var(--dl-ink-3)]">{health.plate[category]} / {PLATE_GOAL[category]}</span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white">
                    <span className="block h-full rounded-full" style={{ width: `${(health.plate[category] / PLATE_GOAL[category]) * 100}%`, background: tones[index % tones.length] }} />
                  </span>
                </button>
              ))}
            </div>
          </div>
          <p className="dl-display mt-5 text-center text-2xl">{plateTotal ? Math.round((plateTotal / 9) * 100) : 0}%</p>
        </section>

        <section className="dl-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <Head icon={<ShoppingBasket />} tone="green" title="This week's meals" sub="Tap a meal to add it to the list" />
            <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-[var(--dl-ink-2)]">
              {boughtCount}/{groceries.length} in basket
            </span>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {meals.slice(0, 5).map((meal, index) => (
              <button
                key={meal.id}
                onClick={() => logMealItems(meal.items)}
                className={`min-h-[78px] rounded-2xl p-3 text-left transition hover:-translate-y-0.5 ${index === 1 ? "bg-indigo-50" : "bg-emerald-50"}`}
              >
                <span className={`text-[10px] font-bold uppercase tracking-wide ${index === 1 ? "text-indigo-600" : "text-emerald-700"}`}>{days[meal.day]}</span>
                <span className="mt-1 block text-xs font-semibold leading-snug text-[var(--dl-ink)]">{meal.name}</span>
              </button>
            ))}
          </div>

          <p className="dl-eyebrow mt-5">GROCERY LIST · MADE FROM THE PLAN · SHARED WITH FAMILY</p>
          <div className="mt-3 grid grid-cols-1 gap-x-5 sm:grid-cols-2">
            {groceries.map((item) => {
              const bought = health.bought.includes(item);
              return (
                <button key={item} onClick={() => toggleGrocery(item)} className="flex items-center gap-3 py-2 text-left text-sm">
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${bought ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white"}`}>
                    {bought && <Check size={13} />}
                  </span>
                  <span className={bought ? "text-[var(--dl-ink-3)] line-through" : "text-[var(--dl-ink)]"}>{item}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function RingStat({ icon, value, label, percent, tone }: { icon: ReactNode; value: string; label: string; percent: number; tone: string }) {
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="flex min-w-[52px] flex-col items-center gap-1">
      <div className="relative h-12 w-12">
        <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="24" cy="24" r={radius} fill="white" stroke={tone} strokeOpacity=".1" strokeWidth="4.5" />
          <circle cx="24" cy="24" r={radius} fill="none" stroke={tone} strokeWidth="4.5" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - percent / 100)} />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center" style={{ color: tone }}>{icon}</span>
      </div>
      <span className="text-[11px] font-semibold text-[var(--dl-ink-2)]">{value}</span>
      <span className="sr-only">{label}</span>
    </div>
  );
}

function Head({ icon, title, sub, tone = "green" }: { icon: ReactNode; title: string; sub: string; tone?: "sky" | "rose" | "green" | "violet" | "amber" }) {
  const colors = {
    sky: "bg-sky-100 text-sky-600",
    rose: "bg-rose-100 text-rose-500",
    green: "bg-emerald-100 text-emerald-600",
    violet: "bg-violet-100 text-violet-600",
    amber: "bg-amber-100 text-amber-600",
  };
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${colors[tone]}`}>{icon}</span>
      <div className="min-w-0">
        <h2 className="dl-display text-2xl leading-tight">{title}</h2>
        <p className="mt-1 text-sm text-[var(--dl-ink-2)]">{sub}</p>
      </div>
    </div>
  );
}

function WaterBottle({ percent, ml }: { percent: number; ml: number }) {
  const fillHeight = 204 * Math.max(0, Math.min(100, percent)) / 100;
  const waterTop = 318 - fillHeight;
  return (
    <svg viewBox="0 0 160 370" className="mt-10 h-[340px] w-auto max-w-full" role="img" aria-label={`1 litre bottle, ${formatLitres(ml)} litres logged today`}>
      <defs>
        <clipPath id="water-bottle-clip">
          <path d="M57 48h46v37c0 10 8 16 17 24 15 15 22 34 22 59v137c0 22-14 35-35 35H53c-21 0-35-13-35-35V168c0-25 7-44 22-59 9-8 17-14 17-24z" />
        </clipPath>
        <linearGradient id="water-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#75d7f5" />
          <stop offset="1" stopColor="#44b4e8" />
        </linearGradient>
      </defs>
      <rect x="52" y="25" width="56" height="28" rx="7" fill="#3154e8" />
      <rect x="55" y="21" width="50" height="7" rx="3.5" fill="#5574ff" />
      <path d="M57 48h46v37c0 10 8 16 17 24 15 15 22 34 22 59v137c0 22-14 35-35 35H53c-21 0-35-13-35-35V168c0-25 7-44 22-59 9-8 17-14 17-24z" fill="#f6fbff" stroke="#c8d6e7" strokeWidth="3" />
      <g clipPath="url(#water-bottle-clip)">
        <path d={`M18 ${waterTop} Q45 ${waterTop - 9} 72 ${waterTop} T142 ${waterTop} L142 346 L18 346Z`} fill="url(#water-fill)" opacity=".95" />
        <path d={`M18 ${waterTop + 5} Q45 ${waterTop - 3} 72 ${waterTop + 5} T142 ${waterTop + 5}`} fill="none" stroke="#a8e8fb" strokeWidth="3" />
      </g>
      <path d="M39 153v143" stroke="white" strokeWidth="5" strokeLinecap="round" opacity=".65" />
      <path d="M119 178h13M119 230h13M119 282h13" stroke="white" strokeWidth="2" strokeLinecap="round" opacity=".7" />
      <text x="80" y="225" textAnchor="middle" fill="#17233a" fontSize="27" fontFamily="Georgia,serif">{formatLitres(ml)} L</text>
      <circle cx="63" cy="326" r="3" fill="#dff7ff" />
      <circle cx="87" cy="338" r="2.5" fill="#dff7ff" />
    </svg>
  );
}

function MusclePanel() {
  return (
    <aside className="flex flex-col items-center rounded-[28px] bg-[#f7f8fc] px-3 py-4">
      <p className="dl-eyebrow">THIS WEEK</p>
      <svg viewBox="0 0 150 285" className="mt-3 h-[275px] w-full max-w-[150px]" aria-label="Illustration of muscle groups">
        <circle cx="75" cy="24" r="22" fill="none" stroke="#d9dfeb" strokeWidth="2" />
        <path d="M58 57Q75 48 92 57l9 24-8 34H57l-8-34z" fill="#e8f4fb" stroke="#d8e3ec" strokeWidth="2" />
        <path d="M58 57Q75 48 92 57l-7 13H65z" fill="#2f9edb" />
        <circle cx="42" cy="78" r="14" fill="#db9200" /><circle cx="108" cy="78" r="14" fill="#db9200" />
        <rect x="47" y="76" width="26" height="34" rx="10" fill="#e5486a" />
        <rect x="77" y="76" width="26" height="34" rx="10" fill="#e5486a" />
        <rect x="24" y="92" width="16" height="62" rx="8" fill="#7c5cff" />
        <rect x="110" y="92" width="16" height="62" rx="8" fill="#7c5cff" />
        <rect x="18" y="160" width="14" height="50" rx="7" fill="#7c5cff" />
        <rect x="118" y="160" width="14" height="50" rx="7" fill="#7c5cff" />
        <rect x="54" y="112" width="42" height="70" rx="13" fill="#0e9f6e" />
        <path d="M75 117v61M57 137h36M57 157h36" stroke="#c5f6e5" strokeWidth="2" />
        <rect x="49" y="187" width="23" height="72" rx="11" fill="#3557e9" />
        <rect x="78" y="187" width="23" height="72" rx="11" fill="#3557e9" />
        <rect x="52" y="263" width="17" height="22" rx="8" fill="#3557e9" />
        <rect x="81" y="263" width="17" height="22" rx="8" fill="#3557e9" />
      </svg>
      <div className="mt-1 flex flex-wrap justify-center gap-1.5">
        <MuscleTag name="Shoulders" color="amber" />
        <MuscleTag name="Chest" color="rose" />
        <MuscleTag name="Arms" color="violet" />
        <MuscleTag name="Core" color="green" />
        <MuscleTag name="Upper back" color="sky" />
        <MuscleTag name="Legs" color="blue" />
      </div>
      <p className="mt-3 text-center text-[10px] text-[var(--dl-ink-3)]">Muscle groups in this plan</p>
    </aside>
  );
}

function MuscleTag({ name, color }: { name: string; color: string }) {
  const styles: Record<string, string> = {
    amber: "bg-amber-100 text-amber-700", rose: "bg-rose-100 text-rose-600", violet: "bg-violet-100 text-violet-600",
    green: "bg-emerald-100 text-emerald-700", sky: "bg-sky-100 text-sky-600", blue: "bg-indigo-100 text-indigo-600",
  };
  return <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${styles[color]}`}>{name}</span>;
}

function StepRoute() {
  return (
    <div className="mt-4 overflow-hidden rounded-[24px] bg-[#e7f4f8]">
      <svg viewBox="0 0 620 190" className="h-[150px] w-full" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="route-sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#dff1f7" /><stop offset="1" stopColor="#eff8f7" /></linearGradient>
        </defs>
        <rect width="620" height="190" fill="url(#route-sky)" />
        <path d="M0 150Q95 132 180 153T355 148T620 132V190H0Z" fill="#d4ebdc" />
        <path d="M0 173Q100 181 174 137T320 111T440 143T620 64" fill="none" stroke="#ffffff" strokeWidth="22" strokeLinecap="round" />
        <path d="M0 173Q100 181 174 137T320 111T440 143T620 64" fill="none" stroke="#cbd5dc" strokeWidth="2.5" strokeDasharray="8 8" />
        <path d="M0 173Q100 181 174 137T320 111" fill="none" stroke="#0e9f6e" strokeWidth="5" strokeLinecap="round" />
        <path d="M140 51h31v36h-31z" fill="#fff" /><path d="M136 51l20-15 20 15z" fill="#f39a65" /><path d="M152 66h8v21h-8z" fill="#5b75d6" />
        <circle cx="318" cy="95" r="12" fill="#559d6b" /><circle cx="332" cy="100" r="10" fill="#68aa77" /><path d="M318 108v22M332 110v19" stroke="#37784d" strokeWidth="4" />
        <circle cx="345" cy="112" r="7" fill="#f2c49c" /><path d="M339 110h12l-2-7h-8z" fill="#526fd6" /><path d="M345 119v20m0-10-8 8m8-8 7 8" stroke="#24364a" strokeWidth="3" strokeLinecap="round" />
        <path d="M500 35v62" stroke="#f0a0ad" strokeWidth="7" /><path d="M500 35v62" stroke="#ffffff" strokeWidth="7" strokeDasharray="10 10" /><path d="M494 35l6-10 6 10z" fill="#8c9de5" />
      </svg>
    </div>
  );
}

function SleepDial({ bed, wake, hours }: { bed: number; wake: number; hours: number }) {
  return (
    <div className="relative mx-auto mt-5 h-[205px] max-w-[390px]">
      <svg viewBox="0 0 390 205" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="sleep-arc-gradient" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#7c5cff" /><stop offset="1" stopColor="#f5a700" /></linearGradient>
        </defs>
        <path d="M58 170A137 137 0 0 1 332 170" fill="none" stroke="#e7eaf1" strokeWidth="13" strokeLinecap="round" />
        <path d="M58 170A137 137 0 0 1 332 170" fill="none" stroke="url(#sleep-arc-gradient)" strokeWidth="13" strokeLinecap="round" strokeDasharray="380 500" />
        {Array.from({ length: 13 }, (_, i) => {
          const angle = Math.PI + (Math.PI * i) / 12;
          const x1 = 195 + Math.cos(angle) * 112;
          const y1 = 170 + Math.sin(angle) * 112;
          const x2 = 195 + Math.cos(angle) * 121;
          const y2 = 170 + Math.sin(angle) * 121;
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#aeb6c7" strokeWidth="1.5" />;
        })}
        <text x="92" y="139" fill="#8a91a4" fontSize="10">22</text><text x="119" y="104" fill="#8a91a4" fontSize="10">00</text>
        <text x="159" y="75" fill="#8a91a4" fontSize="10">02</text><text x="198" y="67" fill="#8a91a4" fontSize="10">04</text>
        <text x="238" y="75" fill="#8a91a4" fontSize="10">06</text><text x="277" y="104" fill="#8a91a4" fontSize="10">08</text>
        <circle cx="75" cy="77" r="19" fill="#7c5cff" stroke="white" strokeWidth="4" /><path d="M79 63a11 11 0 1 0 9 18 12 12 0 0 1-9-18z" fill="white" />
        <circle cx="315" cy="77" r="19" fill="#f5a700" stroke="white" strokeWidth="4" /><circle cx="315" cy="77" r="7" fill="none" stroke="white" strokeWidth="2" /><path d="M315 65v-4m0 32v-4m12-12h4m-32 0h4m20-8 3-3m-22 22 3-3m16 0 3 3m-22-22 3 3" stroke="white" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div className="absolute inset-x-0 top-[92px] text-center">
        <p className="dl-display text-4xl leading-none">{formatDuration(hours)}</p>
        <p className="mt-1 text-xs text-[var(--dl-ink-3)]">{formatClock(bed)} → {formatClock(wake)}</p>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-2">
        <span className="rounded-full bg-violet-100 px-3 py-1 text-[11px] font-semibold text-violet-600">Bed {formatClock(bed)}</span>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-700">Wake {formatClock(wake)}</span>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold text-emerald-700">{hours >= 7 ? "On target" : "Room to improve"}</span>
      </div>
    </div>
  );
}

function TimeField({ label, icon, value, onChange }: { label: string; icon: ReactNode; value: number; onChange: (value: string) => void }) {
  return (
    <label className="block text-xs text-[var(--dl-ink-3)]">
      <span className="mb-1 flex items-center gap-1.5">{icon}{label}</span>
      <input type="time" className="w-full rounded-xl border border-[var(--dl-border)] bg-white p-2 text-sm text-[var(--dl-ink)]" value={toInputTime(value)} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function NightSky({ hours }: { hours: number }) {
  return (
    <svg viewBox="0 0 520 150" className="mt-2 h-[145px] w-full" aria-label={`Planned sleep duration ${hours} hours`}>
      {Array.from({ length: 32 }, (_, i) => <circle key={i} cx={(i * 83 + 13) % 510} cy={(i * 47 + 17) % 130} r={i % 5 === 0 ? 2.1 : 1.2} fill="#dce6ff" opacity={i % 3 === 0 ? .9 : .55} />)}
      <path d="M0 105Q55 90 105 85T208 90T312 67T416 78T520 55" fill="none" stroke="#9ca9e8" strokeWidth="2" strokeDasharray="5 6" opacity=".65" />
      <circle cx="90" cy="88" r="14" fill="#6e7cb5" opacity=".45" /><circle cx="90" cy="88" r="5" fill="#e6edff" />
      <circle cx="260" cy="78" r="22" fill="#6e7cb5" opacity=".35" /><path d="M260 65l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#fff0b7" />
      <circle cx="430" cy="67" r="17" fill="#6e7cb5" opacity=".4" /><path d="M430 56l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff0b7" />
    </svg>
  );
}

function SleepTrend({ values }: { values: number[] }) {
  const points = values.map((value, index) => `${24 + index * 78},${116 - Math.max(0, Math.min(10, value)) * 9}`).join(" ");
  return (
    <svg viewBox="0 0 520 145" className="mt-2 h-[145px] w-full" aria-label="Sleep hours over the last seven nights">
      {Array.from({ length: 28 }, (_, i) => <circle key={i} cx={(i * 97 + 11) % 510} cy={(i * 37 + 13) % 130} r="1.5" fill="#dce6ff" opacity=".65" />)}
      <polyline points={points} fill="none" stroke="#b8b9ff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {values.map((value, index) => <circle key={index} cx={24 + index * 78} cy={116 - Math.max(0, Math.min(10, value)) * 9} r="5" fill={value >= 7 ? "#ffe7a3" : "#b8c3ef"} stroke="#d9e0ff" strokeWidth="1.5" />)}
    </svg>
  );
}

function PlateGraphic({ total }: { total: number }) {
  const percent = Math.max(0, Math.min(100, (total / 9) * 100));
  return (
    <div className="flex items-center justify-center py-2">
      <div className="relative flex aspect-square w-full max-w-[230px] items-center justify-center rounded-full border-[10px] border-slate-100 bg-white shadow-inner">
        <div className="absolute inset-[12px] rounded-full" style={{ background: `conic-gradient(#0e9f6e 0 ${percent * .45}%, #e5486a ${percent * .45}% ${percent * .68}%, #f5a700 ${percent * .68}% ${percent * .84}%, #7c5cff ${percent * .84}% ${percent}%, #f1f3f7 ${percent}% 100%)` }} />
        <div className="relative flex h-[58%] w-[58%] flex-col items-center justify-center rounded-full bg-white text-center shadow-sm">
          <Utensils size={23} className="text-amber-500" />
          <span className="dl-display mt-1 text-3xl">{total}/9</span>
          <span className="text-[10px] text-[var(--dl-ink-3)]">portions</span>
        </div>
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-12 text-center text-sm text-[var(--dl-ink-3)]">{text}</p>;
}

function numberTone(index: number) {
  return ["bg-rose-100 text-rose-600", "bg-amber-100 text-amber-600", "bg-sky-100 text-sky-600", "bg-emerald-100 text-emerald-600", "bg-indigo-100 text-indigo-600"][index % 5];
}

function toInputTime(value: number) {
  const minutes = ((value % 1440) + 1440) % 1440;
  return `${Math.floor(minutes / 60).toString().padStart(2, "0")}:${(minutes % 60).toString().padStart(2, "0")}`;
}

function formatClock(value: number) {
  const minutes = ((value % 1440) + 1440) % 1440;
  return `${Math.floor(minutes / 60).toString().padStart(2, "0")}:${(minutes % 60).toString().padStart(2, "0")}`;
}

function formatMinutes(value: number) {
  return formatClock(value);
}

function formatWaterDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function formatDuration(value: number) {
  const hours = Math.floor(value);
  const minutes = Math.round((value - hours) * 60);
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}
