"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { BookOpen, CalendarDays, Cloud, CloudRain, CloudSnow, Database, HeartPulse, House, Lightbulb, LogOut, Moon, MoonStar, Mountain, NotebookPen, PenLine, Plus, Search, Sun, Sunrise, Sunset, SunMoon, Sparkles, Users, Wallet, X, Check, Droplets, Footprints, Target, BookMarked, Receipt, CalendarClock, Plane, Flower2 } from "lucide-react";
import CalendarPage from "./CalendarPage";
import MoneyPage from "./MoneyPage";
import HealthPage from "./HealthPage";
import JournalPage from "./JournalPage";
import DataPage from "./DataPage";
import IdeasPage from "./IdeasPage";
import FirebaseAccess from "./FirebaseAccess";
import { firebaseAuth } from "./firebase";
import PlansPage from "./PlansPage";
import DayDial from "./DayDial";
import CommandBar, { type Command } from "./CommandBar";
import LifeRow, { sip } from "./LifeRow";
import { formatLitres, healthStore, healthSummary } from "./data/health";
// import { libraryStore, readPages } from "./data/library";
import { CURRENCY, daysUntil, moneyStore, recordSpend, spentToday } from "./data/money";
import { journalStore, journalSummary } from "./data/journal";
import CloseDay, { type DayStat } from "./CloseDay";
import { CountUp, RiseText, Ticker, burst, trail } from "./motion";
import { fmt, useDay, type DayState, type Tone } from "./store";
import { toggleTheme, useTheme } from "./theme";
import WeeklyReview, { weeklyReview } from "./WeeklyReview";
import DayScene, { DAY_END, DAY_START, PHASE_HOUR, phaseFor, type Phase, type Weather } from "./DayScene";
import NotesPanel from "./NotesPanel";
import NeedsAttention from "./NeedsAttention";
import QuickCapture, { quickCapture } from "./QuickCapture";
import { startLinks } from "./links";
import { DayTimeline, FocusCard, HabitBoard, MoodCard, TasksCard, WeekCard } from "./widgets";
import { plansStore, plansSummary } from "./data/plans";
import { familyStore, familySummary } from "./data/family";
import { calendarStore, classesForDate, iso, type ClassSlot } from "./data/calendar";
import { classAttendanceKey, classAttendanceStore, type ClassAttendanceStatus } from "./data/classAttendance";
import { moneySummary, money as moneyFmt } from "./data/money";
// import { booksRead, librarySummary } from "./data/library";

export type View = "today" | "calendar" | "plans" | "health" | "money" | "family" | "library" | "journal" | "ideas" | "data";

const NAV: { id: View; label: string; Icon: typeof House }[] = [
  { id: "today", label: "Today", Icon: House },
  { id: "calendar", label: "Calendar", Icon: CalendarDays },
  { id: "plans", label: "Plans", Icon: Mountain },
  { id: "health", label: "Health", Icon: HeartPulse },
  { id: "money", label: "Money", Icon: Wallet },
  // { id: "family", label: "Family", Icon: Users },
  // { id: "library", label: "Library", Icon: BookOpen },
  { id: "journal", label: "Journal", Icon: PenLine },
  { id: "ideas", label: "Ideas inbox", Icon: Lightbulb },
  { id: "data", label: "Page data", Icon: Database },
];

const PHASES: { id: Phase; Icon: typeof Sun; label: string }[] = [
  { id: "dawn", Icon: Sunrise, label: "Dawn" },
  { id: "day", Icon: Sun, label: "Day" },
  { id: "dusk", Icon: Sunset, label: "Dusk" },
  { id: "night", Icon: Moon, label: "Night" },
];

/** Live clock; ?t=14:30 in the URL pins the time for demos and screenshots. */
function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const pin = new URLSearchParams(window.location.search).get("t");
    const make = () => {
      const d = new Date();
      if (pin && /^\d{1,2}:\d{2}$/.test(pin)) {
        const [hh, mm] = pin.split(":").map(Number);
        d.setHours(hh, mm, 0, 0);
      }
      return d;
    };
    const refresh = () => setNow(make());
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    const id = setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);
  return now;
}

/** HH:MM:SS that ticks every second. */
function LiveClock({ baseMin }: { baseMin: number }) {
  const [sec, setSec] = useState(() => new Date().getSeconds());
  useEffect(() => {
    const id = setInterval(() => setSec(new Date().getSeconds()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="tabular-nums">
      {fmt(baseMin)}
      <span className="opacity-60">:{String(sec).padStart(2, "0")}</span>
    </span>
  );
}

const WEATHER: { id: Weather; label: string; temp: number; Icon: typeof Sun }[] = [
  { id: "clear", label: "clear", temp: 14, Icon: Sun },
  { id: "cloudy", label: "cloudy", temp: 11, Icon: Cloud },
  { id: "rain", label: "rain", temp: 9, Icon: CloudRain },
  { id: "snow", label: "snow", temp: -1, Icon: CloudSnow },
];

function Today({ s, now, onCloseDay, go }: { s: DayState; now: Date; onCloseDay: () => void; go: (v: View) => void }) {
  const calendar = calendarStore.use() ?? calendarStore.get();
  const attendance = classAttendanceStore.use() ?? classAttendanceStore.get();
  const todaysClasses = classesForDate(calendar, iso(now));
  const [wx, setWx] = useState(0);
  const weather = WEATHER[wx];
  const realMin = now.getHours() * 60 + now.getMinutes();
  const [pinned, setPinned] = useState<Phase | null>(null);
  const [hop, setHop] = useState(0);
  const phase = pinned ?? phaseFor(realMin);
  const sceneMin = pinned ? PHASE_HOUR[pinned] : realMin;
  const dark = phase === "night" || phase === "dusk";
  const day = (now.getDay() + 6) % 7; // Monday = 0

  const hello = realMin < 12 * 60 ? "Good morning" : realMin < 18 * 60 ? "Good afternoon" : "Good evening";
  const left = s.blocks.filter((b) => b.start >= realMin).length;
  const dayPct = Math.round(Math.max(0, Math.min(1, (realMin - DAY_START) / (DAY_END - DAY_START))) * 100);
  const topLeft = s.tasks.filter((t) => t.top && !t.done).length;
  const habitsLeft = s.habits.filter((h) => !h.week[day]).length;
  const evening = realMin >= 18 * 60;
  const reflect = (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
      <MoodCard s={s} />
      <WeekCard s={s} day={day} date={now} />
    </div>
  );

  return (
    <div className="space-y-5 pb-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="dl-light cursor-pointer"
        onMouseMove={(e) => trail(e.clientX, e.clientY)}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          burst(e.clientX, e.clientY, { count: 12, word: hop % 3 === 2 ? "Ring ring!" : undefined });
          setHop((h) => h + 1);
        }}
        title="Tap the scene"
      >
        <DayScene phase={phase} minutes={sceneMin} hop={hop} weather={weather.id} className="min-h-[600px] sm:min-h-[420px]">
          <div className="flex h-full flex-col gap-6 p-5 sm:p-8 lg:flex-row lg:items-center lg:gap-8">
            {/* Left: greeting, the day in three numbers, actions */}
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-white/90 uppercase">
                  <span className="dl-live" /> Live · {now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
                </p>
                <button
                  onClick={() => setWx((w) => (w + 1) % WEATHER.length)}
                  title="Tap to change the weather"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-[12.5px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25 lg:hidden"
                >
                  <weather.Icon className="h-3.5 w-3.5" />
                  <LiveClock baseMin={realMin} />
                </button>
              </div>
              <h1 className="mt-3 text-[44px] leading-[0.98] text-white sm:text-[60px] lg:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,0.3)" }}>
                <RiseText text={`${hello},`} delay={0.1} />
                <br />
                <span className="italic opacity-95">
                  {s.name || "Legion"}
                </span>
              </h1>
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-3 max-w-[420px] text-[14.5px] leading-snug text-white/85">
                <Ticker
                  lines={[
                    left ? `${left} ${left === 1 ? "block" : "blocks"} still ahead. The dial shows where each one sits.` : "The plan is done. Anything else is a bonus.",
                    topLeft ? `${topLeft} of your top three to go. You've got this.` : "Top three done. Nicely handled.",
                    "Hover an arc on the dial to see that block.",
                  ]}
                />
              </motion.p>

              <div className="mt-5 grid max-w-[460px] grid-cols-3 gap-2">
                {[
                  { k: "Left", v: left, of: s.blocks.length },
                  { k: "Focus", v: s.focus.done, of: s.focus.goal },
                  { k: "Habits", v: s.habits.length - habitsLeft, of: s.habits.length },
                ].map((x, i) => (
                  <motion.div
                    key={x.k}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.7 + i * 0.08, type: "spring", stiffness: 260, damping: 24 }}
                    whileHover={{ y: -3 }}
                    className="rounded-2xl border border-white/25 bg-white/12 px-3 py-2.5 text-white backdrop-blur-md"
                  >
                    <p className="text-[10.5px] font-semibold tracking-[0.12em] text-white/75 uppercase">{x.k}</p>
                    <p className="mt-0.5 flex items-baseline gap-1">
                      <span className="dl-display text-[28px] leading-none"><CountUp value={x.v} /></span>
                      <span className="text-[12px] text-white/70">/ {x.of}</span>
                    </p>
                    <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/20">
                      <motion.span className="block h-full rounded-full bg-white" initial={{ width: 0 }} animate={{ width: `${x.of ? (x.v / x.of) * 100 : 0}%` }} transition={{ delay: 0.9 + i * 0.1, duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
                    </span>
                  </motion.div>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <button
                  onClick={onCloseDay}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-[13px] font-semibold text-[var(--dl-ink)] shadow-lg transition-transform hover:scale-[1.03]"
                >
                  <MoonStar className="h-4 w-4" /> Close the day
                </button>
                <button onClick={toggleTheme} aria-label="Switch light or dark mode" className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md md:hidden">
                  <SunMoon className="h-4 w-4" />
                </button>
                <div className="hidden gap-1 rounded-full border border-white/25 bg-white/12 p-1 backdrop-blur-md sm:flex" role="group" aria-label="Sky">
                  {PHASES.map(({ id, Icon, label }) => (
                    <button
                      key={id}
                      onClick={() => setPinned(pinned === id ? null : id)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white transition-colors"
                      style={{ background: phase === id ? "rgba(255,255,255,0.95)" : "transparent", color: phase === id ? "var(--dl-ink)" : undefined }}
                      title={id === phaseFor(realMin) ? `${label} (now)` : label}
                      aria-pressed={phase === id}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: clock + the day dial */}
            <div className="flex shrink-0 flex-col items-center gap-2 self-center">
              <button
                onClick={() => setWx((w) => (w + 1) % WEATHER.length)}
                title="Tap to change the weather"
                className="hidden items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-[13px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25 lg:inline-flex"
              >
                <weather.Icon className="h-3.5 w-3.5" />
                <LiveClock baseMin={realMin} />
                <span className="text-white/75">· {weather.temp}° {weather.label}</span>
              </button>
              <div className="hidden sm:block"><DayDial blocks={s.blocks} minutes={sceneMin} size={300} /></div>
              <div className="sm:hidden"><DayDial blocks={s.blocks} minutes={sceneMin} size={270} /></div>
            </div>
          </div>
        </DayScene>
      </motion.div>

      {/* Today at a glance: water, steps, reading, money, trips (each tile opens its page) */}
      <LifeRow go={go} />

      <ClassAttendance date={iso(now)} records={attendance.records} classes={todaysClasses} go={go} />


      {/* Evening: look back first (unfinished tasks, mood), then the rest */}
      {evening && reflect}

      {/* 1 · Plan: when things happen, and what matters most */}
      <DayTimeline s={s} minutes={realMin} classes={todaysClasses} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <TasksCard s={s} />
        <FocusCard s={s} />
      </div>

      {/* 2 · Track: the rest of today */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <NeedsAttention now={now} />
        <HabitBoard s={s} day={day} half />
      </div>

      {/* 3 · Reflect */}
      {!evening && reflect}
    </div>
  );
}

function ClassAttendance({ date, records, classes, go }: { date: string; records: Record<string, ClassAttendanceStatus>; classes: ClassSlot[]; go: (v: View) => void }) {
  const labels: Record<ClassAttendanceStatus, string> = {
    going: "Going",
    "not-going": "Not going",
    attended: "Attended",
    absent: "Absent",
  };
  const record = (classId: string, value: string) => {
    classAttendanceStore.update((state) => {
      const next = { ...state.records };
      const key = classAttendanceKey(date, classId);
      if (value) next[key] = value as ClassAttendanceStatus;
      else delete next[key];
      return { records: next };
    });
  };

  return (
    <section className="dl-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="dl-eyebrow">Your day</p>
          <h2 className="dl-display mt-1 text-2xl">Class attendance</h2>
          <p className="mt-1 text-xs text-[var(--dl-ink-3)]">Record whether you plan to go, or what happened.</p>
        </div>
        <button type="button" onClick={() => go("calendar")} className="dl-btn dl-btn-ghost h-9 px-3 text-xs"><CalendarDays className="h-3.5 w-3.5" /> Edit timetable</button>
      </div>
      {classes.length ? (
        <div className="divide-y" style={{ borderColor: "var(--dl-line)" }}>
          {classes.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <span className="min-w-[100px] text-xs font-semibold tabular-nums text-[var(--dl-ink-3)]">{fmt(item.start)}–{fmt(item.end)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{item.title}</span>
                {item.where && <span className="mt-0.5 block text-[11px] text-[var(--dl-ink-3)]">{item.where}</span>}
              </span>
              <select
                className="dl-input dl-select h-9 w-full max-w-[150px] text-xs"
                aria-label={`Attendance for ${item.title}`}
                value={records[classAttendanceKey(date, item.id)] ?? ""}
                onChange={(event) => record(item.id, event.target.value)}
              >
                <option value="">Record status</option>
                {(Object.entries(labels) as [ClassAttendanceStatus, string][]).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--dl-surface-2)] px-4 py-5 text-center">
          <p className="text-sm font-medium">No classes scheduled for today.</p>
          <p className="mt-1 text-xs text-[var(--dl-ink-3)]">Add your subjects and times in Calendar to track attendance here.</p>
        </div>
      )}
    </section>
  );
}

function SectionPage({ view, s, now }: { view: View; s: DayState; now: Date }) {
  const fallbackView = view;
  if (view === "data") return <DataPage />;
  if (view === "plans") return <PlansPage />;
  if (view === "calendar") return <CalendarPage now={now} />;
  if (view === "money") return <MoneyPage now={now} />;
  if (view === "health") return <HealthPage />;
  if (view === "journal") return <JournalPage />;
  if (view === "ideas") return <IdeasPage />;

  const plans = plansStore.get();
  const family = familyStore.get();
  const health = healthStore.get();
  const money = moneyStore.get();
  // const library = libraryStore.get();
  const journal = journalStore.get();
  const cal = calendarStore.get();
  const page = {
    calendar: { title: "Calendar", note: "The moments and plans coming up.", icon: CalendarDays, tone: "blue" as const },
    plans: { title: "Plans & goals", note: "Keep the bigger picture moving, one milestone at a time.", icon: Mountain, tone: "violet" as const },
    health: { title: "Health", note: "A kind check-in with your body and energy.", icon: HeartPulse, tone: "green" as const },
    money: { title: "Money", note: "A clear view of today’s spending and the things you’re saving for.", icon: Wallet, tone: "sun" as const },
    family: { title: "Family & home", note: "The people, routines and little jobs that make home work.", icon: Users, tone: "pink" as const },
    library: { title: "Library", note: "What you’re reading, what’s next and the pages adding up.", icon: BookOpen, tone: "violet" as const },
    journal: { title: "Journal", note: "A space to notice how the days have been feeling.", icon: PenLine, tone: "coral" as const },
    ideas: { title: "Ideas inbox", note: "Catch a thought now and connect it to a project later.", icon: Lightbulb, tone: "sun" as const },
    data: { title: "Page data", note: "Your planner data and storage controls.", icon: Database, tone: "blue" as const },
    today: { title: "Today", note: "Your day at a glance.", icon: House, tone: "blue" as const },
  }[fallbackView];
  const upcoming = cal.events.filter((e) => e.date >= `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,8);
  const statTile = (label: string, value: React.ReactNode, icon: typeof Check, tone: Tone = "blue", detail?: string) => { const Icon = icon; return <div key={`stat-${label}`} className="dl-card p-4 sm:p-5"><div className="flex items-center gap-2 text-[var(--dl-ink-3)]"><Icon className="h-4 w-4"/><span className="dl-eyebrow">{label}</span></div><p className="dl-display mt-3 text-[30px] leading-none">{value}</p>{detail && <p className="mt-2 text-[12px] text-[var(--dl-ink-2)]">{detail}</p>}<span className="sr-only">{tone}</span></div>; };
  const listCard = (title: string, icon: typeof Check, rows: { title: string; detail?: string; badge?: string }[], tone: Tone = "blue") => { const Icon = icon; return <section key={`section-${title}`} className="dl-card min-w-0 p-5 sm:p-6"><div className="mb-4 flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{background:`var(--dl-soft-${tone})`,color:`var(--dl-tone-${tone})`}}><Icon className="h-[18px] w-[18px]"/></span><h2 className="dl-display text-[22px]">{title}</h2></div>{rows.length ? <div className="divide-y" style={{borderColor:"var(--dl-line)"}}>{rows.map((r,i)=><div key={`${r.title}-${i}`} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate text-[13px] font-semibold">{r.title}</p>{r.detail&&<p className="mt-0.5 truncate text-[11.5px] text-[var(--dl-ink-3)]">{r.detail}</p>}</div>{r.badge&&<span className="dl-chip dl-chip-grey shrink-0">{r.badge}</span>}</div>)}</div> : <p className="text-sm text-[var(--dl-ink-3)]">Nothing here yet.</p>}</section>; };
  let stats: React.ReactNode[] = [], sections: React.ReactNode[] = [];
  if (fallbackView === "calendar") { stats = [statTile("Upcoming", upcoming.length, CalendarClock),statTile("This month", cal.events.filter(e=>e.date.startsWith(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`)).length, Check,"green","Events on your calendar")]; sections=[listCard("Coming up",CalendarDays,upcoming.map(e=>({title:e.title,detail:`${new Date(`${e.date}T12:00:00`).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})}${e.start!=null?` · ${fmt(e.start)}`:" · All day"}`,badge:e.kind})))]; }
  if (fallbackView === "plans") { stats=[statTile("Goal progress",`${plansSummary(plans).goalsPct}%`,Target),statTile("Trips planned",plans.trips.length,Plane,"sky",plansSummary(plans).nextTrip?`Next: ${plansSummary(plans).nextTrip?.name}`:"Add a trip when you’re ready")]; sections=[listCard("Goals",Mountain,plans.goals.map(g=>({title:g.name,detail:g.why,badge:`${g.milestones.filter(x=>x.done).length}/${g.milestones.length} milestones`})),"violet"),listCard("Trips & getaways",Plane,plans.trips.map(t=>({title:t.name,detail:`${t.place} · ${new Date(`${t.date}T12:00:00`).toLocaleDateString(undefined,{month:"short",day:"numeric"})}`,badge:`${t.list.filter(x=>x.done).length}/${t.list.length} packed`})),"sky")]; }
  if (fallbackView === "health")
    { const h=healthSummary(health); 
      stats=[statTile("Water",`${formatLitres(h.waterMl)}/${formatLitres(h.waterGoalMl)} L`
        ,Droplets,"sky","litres today"),statTile("Steps",h.steps.toLocaleString(),Footprints,"green",`Goal ${h.stepGoal.toLocaleString()}`),statTile("Sleep",`${h.sleepHours}h`,Moon,"violet","last night")]; sections=[listCard("Today’s movement",HeartPulse,health.workout.exercises.map(e=>({title:e.name,detail:e.reps,badge:`${e.done}/${e.sets} sets`})),"green"),listCard("Meals this week",Flower2,health.meals.filter(m=>m.on).map(m=>({title:m.name,detail:m.items.join(" · ")})),"coral")]; }
  if (fallbackView === "money") { const ms=moneySummary(money,now); const estimates=money.bills.filter(b=>daysUntil(b.day,now)<=20).sort((a,b)=>daysUntil(a.day,now)-daysUntil(b.day,now)); stats=[statTile("Spent today",moneyFmt(spentToday(money),2),Receipt,"coral","Card purchases and loan payments included"),statTile("Savings jars",money.jars.length,Wallet,"green",`${ms.savedPct}% of goals saved`)]; sections=[listCard("Today’s spending",Receipt,money.spends.map(x=>({title:x.label,detail:`${x.at} · ${x.cat}`,badge:moneyFmt(x.amount,2)})),"coral"),listCard("Savings goals",Target,money.jars.map(j=>({title:`${j.emoji} ${j.name}`,detail:`${moneyFmt(j.saved)} of ${moneyFmt(j.goal)}`,badge:`${Math.round(j.saved/j.goal*100)}%`})),"green"),listCard("Upcoming spend estimate",CalendarClock,estimates.map(b=>({title:b.name,detail:`Due in ${daysUntil(b.day,now)} days · recurring`,badge:moneyFmt(b.amount)})),"sun")]; }
  if (fallbackView === "family") { const fs=familySummary(family); stats=[statTile("People at home",family.people.length,Users),statTile("Chores to do",fs.choresLeft,Check,"coral"),statTile("Plants thirsty",fs.thirstyPlants,Flower2,"green")]; sections=[listCard("Home team",Users,family.people.map(p=>({title:p.name,detail:p.role})),"pink"),listCard("Shared to-dos",Check,family.chores.map(c=>({title:c.text,detail:`With ${family.people.find(p=>p.id===c.who)?.name??c.who}`,badge:c.done?"Done":"To do"})),"blue"),listCard("Keep in touch",HeartPulse,family.friends.map(f=>({title:f.name,detail:`Last call ${f.last} days ago · every ${f.every} days`,badge:f.last>=f.every?"Check in":"On track"})),"coral")]; }
  // if (view === "library") { const ls=librarySummary(library); stats=[statTile("Books read",booksRead(library),BookMarked,"violet",`Goal: ${library.goal} this year`),statTile("Pages this week",library.pagesLog.slice(-7).reduce((a,b)=>a+b,0),BookOpen,"blue")]; sections=[listCard("Reading now",BookOpen,ls.current?[{title:ls.current.title,detail:`by ${ls.current.author}`,badge:`p. ${ls.current.page} / ${ls.current.pages}`}]:[],"violet"),listCard("Up next",BookMarked,library.queue.map(id=>{const b=library.books.find(x=>x.id===id);return {title:b?.title??"Book",detail:b?.author,badge:"Queued"}}),"blue")]; }
  if (fallbackView === "journal") { const entries=[...journal.entries].sort((a,b)=>b.date.localeCompare(a.date)); stats=[statTile("Entries",journal.entries.length,PenLine,"violet"),statTile("Days logged",Object.keys(journal.days).length,CalendarDays,"green","This year")]; sections=[listCard("Recent reflections",PenLine,entries.map(e=>({title:e.title,detail:`${new Date(`${e.date}T12:00:00`).toLocaleDateString(undefined,{month:"short",day:"numeric"})} · ${e.tags.join(" · ")}`,badge:["","Rough","Low","Okay","Good","Great"][e.mood]??"Entry"})),"violet"),listCard("Gratitude lately",Sparkles,Object.entries(journal.days).slice(-5).reverse().map(([date,d])=>({title:new Date(`${date}T12:00:00`).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}),detail:d.grat.join(" · ")})),"sun")]; }
  return <div className="space-y-5 pb-8"><header className="dl-card flex items-center gap-4 p-5 sm:p-7"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary)]"><page.icon className="h-6 w-6"/></span><div><p className="dl-eyebrow">Your planner</p><h1 className="dl-display mt-1 text-[32px] leading-none sm:text-[38px]">{page.title}</h1><p className="mt-2 text-[13px] text-[var(--dl-ink-2)]">{page.note}</p></div></header><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{stats}</div><div className="grid gap-5 lg:grid-cols-2">{sections}</div></div>;
}

export default function Planner() {
  const dark = useTheme() === "dark";
  const s = useDay();
  const now = useClock();
  const [view, setViewState] = useState<View>("today");
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(!firebaseAuth);
  useEffect(() => {
    if (!firebaseAuth) return;
    return onAuthStateChanged(firebaseAuth, (user) => {
      setSignedInEmail(user?.email ?? (user ? "Signed in" : null));
      setAuthReady(true);
    });
  }, []);
  const logOut = () => { if (firebaseAuth) void signOut(firebaseAuth); };

  // The page lives in the URL hash so refresh and back work.
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1) as View;
      setViewState(NAV.some((n) => n.id === h) ? h : "today");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const setView = (v: View) => {
    if (window.location.hash.slice(1) !== v) window.location.hash = v;
    setViewState(v);
    document.querySelector("main")?.scrollTo({ top: 0 });
  };
  useEffect(() => startLinks(), []);
  const [notesOpen, setNotesOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  // The notes column on wide screens can be hidden; the choice is remembered.
  const [notesShown, setNotesShown] = useState(true);
  useEffect(() => {
    if (localStorage.getItem("planner_notes_shown") === "0") setNotesShown(false);
  }, []);
  const showNotes = (v: boolean) => {
    setNotesShown(v);
    localStorage.setItem("planner_notes_shown", v ? "1" : "0");
  };
  const [closeOpen, setCloseOpen] = useState(false);

  if (!authReady || !signedInEmail) return <FirebaseAccess />;

  if (!s || !now) {
    return (
      <div className="flex h-full items-center justify-center gap-1.5">
        <span className="dl-dot" />
        <span className="dl-dot" style={{ animationDelay: "0.15s" }} />
        <span className="dl-dot" style={{ animationDelay: "0.3s" }} />
      </div>
    );
  }

  const minutes = now.getHours() * 60 + now.getMinutes();
  const day = (now.getDay() + 6) % 7;
  const total = s.tasks.length + s.habits.length;
  const ticked = s.tasks.filter((t) => t.done).length + s.habits.filter((h) => h.week[day]).length;
  const ready = Math.round((ticked / Math.max(1, total)) * 100);

  const commands: Command[] = [
    ...NAV.map((n) => ({ id: `go-${n.id}`, label: n.label, group: "Go to" as const, Icon: n.Icon, run: () => setView(n.id) })),
    { id: "do-add", label: "Quick add anything", hint: "N", group: "Do" as const, Icon: Plus, run: () => quickCapture.open() },
    { id: "do-theme", label: dark ? "Light mode" : "Dark mode", prefixes: ["dark mode", "light mode"], group: "Do" as const, Icon: dark ? Sun : Moon, run: toggleTheme },
    { id: "do-review", label: "Start weekly review", group: "Do" as const, Icon: Sparkles, run: () => weeklyReview.open() },
  ];
  commands.push(
    { id: "close", label: "Close the day", group: "Do", Icon: MoonStar, run: () => setCloseOpen(true) },
    { id: "sip", label: "Log a 1 L bottle", hint: "water", group: "Log", Icon: Sparkles, prefixes: ["water", "drink", "sip"], run: () => (sip(), "1 L bottle logged.") },
    // {
    //   id: "pages",
    //   label: "Log pages read",
    //   hint: "log 20 pages",
    //   group: "Log",
    //   Icon: BookOpen,
    //   prefixes: ["log", "read"],
    //   run: (t) => {
    //     const n = Number(t.match(/\d+/)?.[0] ?? 10);
    //     readPages(n);
    //     return `${n} pages logged`;
    //   },
    // },
    {
      id: "spend",
      label: "Add a spend",
      hint: "spent 12 coffee",
      group: "Log",
      Icon: Wallet,
      prefixes: ["spent", "spend", "paid"],
      run: (t) => {
        const amount = Number(t.match(/\d+(\.\d+)?/)?.[0] ?? 0);
        if (!amount) return "Add an amount, like “spent 12 coffee”";
        const label = t.replace(/^(spent|spend|paid)\s*/i, "").replace(/[$₹€£]?\d+(\.\d+)?/, "").trim() || "Spend";
        const d = new Date();
        recordSpend({ id: Math.random().toString(36).slice(2, 9), label: label[0].toUpperCase() + label.slice(1), amount, cat: "food", at: fmt(d.getHours() * 60 + d.getMinutes()), date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` });
        return `${CURRENCY}${amount} logged`;
      },
    },
  );
  const hs = healthStore.get();
  const hsum = healthSummary(hs);
  // const ls = libraryStore.get();
  const js = journalSummary(journalStore.get());

  const doneBlocks = s.blocks.filter((b) => b.end <= minutes).length;
  const stats: DayStat[] = [
    { label: "Tasks ticked", value: s.tasks.filter((t) => t.done).length, of: s.tasks.length, color: "#7c5cff" },
    { label: "Habits", value: s.habits.filter((h) => h.week[day]).length, of: s.habits.length, color: "#e5486a" },
    { label: "Focus sessions", value: s.focus.done, of: s.focus.goal, color: "#0e9f6e" },
    { label: "Blocks done", value: doneBlocks, of: s.blocks.length, color: "#3451e8" },
    { label: "Water", value: hsum.waterMl / 1000, of: hsum.waterGoalMl / 1000, unit: "L", color: "#1d8fe1" },
    { label: "Steps", value: hsum.steps, of: hsum.stepGoal, color: "#0e9f6e" },
    // { label: "Pages read", value: ls.pagesLog?.[ls.pagesLog.length - 1] ?? 0, color: "#7c5cff" },
    { label: `Spent (${CURRENCY})`, value: Math.round(spentToday(moneyStore.get())), color: "#d48a00" },
    { label: "Grateful for", value: js.gratitudeToday, of: 3, color: "#e0559b" },
  ];

  const quickAdd = () => quickCapture.open();

  return (
    <div className="flex h-full">
      <FirebaseAccess />
      {/* Floating icon rail */}
      <aside className="hidden shrink-0 py-4 pl-4 md:flex">
        <div className="flex w-[68px] flex-col items-center gap-1.5 rounded-[26px] py-4" style={{ background: "var(--dl-surface)", boxShadow: "var(--dl-shadow)" }}>
          <button
            onClick={quickAdd}
            title="Quick add (N)"
            aria-label="Quick add"
            className="group/plus mb-3 flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md transition-transform hover:scale-110"
            style={{ background: "var(--dl-primary)" }}
          >
            <Plus className="h-5 w-5 transition-transform duration-300 group-hover/plus:rotate-90" strokeWidth={2.5} />
          </button>
          <button
            onClick={() => setCmdOpen(true)}
            title="Search and commands (⌘K)"
            aria-label="Search and commands"
            className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--dl-ink-3)] transition-colors hover:bg-[var(--dl-surface-2)] hover:text-[var(--dl-primary)]"
          >
            <Search className="dl-hop-icon h-[19px] w-[19px]" />
          </button>
          {NAV.map(({ id, label, Icon }) => {
            const on = view === id;
            return (
              <button
                key={id}
                onClick={() => setView(id)}
                title={label}
                aria-label={label}
                className="group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-colors"
                style={{ color: on ? "var(--dl-primary)" : "var(--dl-ink-3)" }}
              >
                {on && <motion.span layoutId="dl-nav-pill" className="absolute inset-0 rounded-2xl" style={{ background: "var(--dl-primary-soft)" }} transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <Icon className="dl-hop-icon relative h-[19px] w-[19px]" />
                <span className="pointer-events-none absolute left-[54px] z-20 -translate-x-1 rounded-lg bg-[var(--dl-solid)] px-2 py-1 text-[11.5px] font-semibold whitespace-nowrap text-white opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100">
                  {label}
                </span>
              </button>
            );
          })}
          <div className="flex-1" />
          {signedInEmail && <button onClick={logOut} title={`Log out (${signedInEmail})`} aria-label="Log out" className="flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--dl-ink-3)] hover:bg-[var(--dl-surface-2)] hover:text-[var(--dl-primary)]"><LogOut className="h-[18px] w-[18px]" /></button>}
          <button onClick={toggleTheme} title={dark ? "Light mode" : "Dark mode"} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} className="flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--dl-ink-3)] hover:bg-[var(--dl-surface-2)]">
            {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <div className="relative mt-1" title={`${ready}% of today's list ticked`}>
            <svg width="44" height="44" className="-rotate-90" aria-hidden>
              <circle cx="22" cy="22" r="18" fill="none" stroke="var(--dl-line)" strokeWidth="3.5" />
              <circle cx="22" cy="22" r="18" fill="none" stroke="var(--dl-mint)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={113} strokeDashoffset={113 * (1 - ready / 100)} style={{ transition: "stroke-dashoffset 0.6s ease" }} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-[12px] font-bold">{ready}</span>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="dl-scroll relative min-w-0 flex-1 overflow-y-auto pb-24 md:pb-10">
        <div className="mx-auto max-w-[1180px] px-3 pt-3 sm:px-6 sm:pt-4">
          {view === "today" && <Today s={s} now={now} onCloseDay={() => setCloseOpen(true)} go={setView} />}
          {view !== "today" && <SectionPage view={view} s={s} now={now} />}
        </div>
      </main>



      {/* Notes: a column on wide screens (can be hidden), a drawer below that */}
      <AnimatePresence initial={false}>
        {notesShown && (
          <motion.aside
            key="notes"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 370, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 32 }}
            className="hidden shrink-0 overflow-hidden xl:flex"
          >
            <div className="flex w-[370px] shrink-0 py-4 pr-4">
              <div className="flex w-full overflow-hidden rounded-[26px]" style={{ background: "var(--dl-surface)", boxShadow: "var(--dl-shadow)" }}>
                <NotesPanel s={s} minutes={minutes} onCollapse={() => showNotes(false)} />
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <button
        onClick={() => (window.matchMedia("(min-width: 1280px)").matches ? showNotes(true) : setNotesOpen(true))}
        className={`dl-btn dl-btn-ai fixed right-4 bottom-20 z-10 h-12 rounded-full px-5 shadow-lg md:bottom-6 ${notesShown ? "xl:hidden" : ""}`}
      >
        <NotebookPen className="h-4 w-4" /> Notes
      </button>

      {notesOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30 xl:hidden" onClick={() => setNotesOpen(false)}>
          <div className="dl-in relative flex h-full w-full max-w-105 bg-white" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setNotesOpen(false)} aria-label="Close notes" className="absolute top-3.5 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5">
              <X className="h-4 w-4" />
            </button>
            <NotesPanel s={s} minutes={minutes} />
          </div>
        </div>
      )}

      <WeeklyReview />
      <QuickCapture />
      <button onClick={quickAdd} aria-label="Quick add" className="fixed right-4 bottom-34 z-10 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg md:hidden" style={{ background: "var(--dl-primary)" }}>
        <Plus className="h-5 w-5" strokeWidth={2.5} />
      </button>
      <CommandBar open={cmdOpen} setOpen={setCmdOpen} commands={commands} />
      <CloseDay open={closeOpen} onClose={() => setCloseOpen(false)} name={s.name} startMin={minutes} blocks={s.blocks} stats={stats} />

      {/* Bottom bar on phones */}
      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" style={{ borderColor: "var(--dl-line)" }}>
        {NAV.map(({ id, label, Icon }) => {
          const on = view === id;
          return (
            <button key={id} onClick={() => setView(id)} className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[9px] font-semibold tracking-tight" style={{ color: on ? "var(--dl-primary)" : "var(--dl-ink-3)" }}>
              <Icon className="h-5 w-5" />
              {label}
            </button>
          );
        })}
        {signedInEmail && <button onClick={logOut} title={`Log out (${signedInEmail})`} aria-label="Log out" className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[9px] font-semibold tracking-tight text-[var(--dl-ink-3)]"><LogOut className="h-5 w-5" />Log out</button>}
      </nav>
    </div>
  );
}
