"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { calendarStore, iso, KINDS, KIND_TONE, type Kind } from "./data/calendar";
import { TONE, uid } from "./store";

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
const timeValue = (value: string) => {
  if (!value) return undefined;
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};
const timeLabel = (value?: number) => value == null ? "All day" : `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

export default function CalendarPage({ now }: { now: Date }) {
  const state = calendarStore.use() ?? calendarStore.get();
  const today = iso(now);
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const [selected, setSelected] = useState(today);
  const [mode, setMode] = useState<"month" | "week">("month");
  const [visible, setVisible] = useState<Kind[]>(KINDS.map((k) => k.id));
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Kind>("me");
  const [time, setTime] = useState("");

  const dates = useMemo(() => {
    if (mode === "week") return Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i));
    const first = startOfWeek(new Date(cursor.getFullYear(), cursor.getMonth(), 1));
    return Array.from({ length: 42 }, (_, i) => addDays(first, i));
  }, [cursor, mode]);
  const entriesOn = (date: string) => state.events.filter((event) => {
    if (!visible.includes(event.kind)) return false;
    return event.date === date || (event.weekly && new Date(`${event.date}T12:00:00`).getDay() === new Date(`${date}T12:00:00`).getDay() && event.date <= date);
  }).sort((a, b) => (a.start ?? -1) - (b.start ?? -1));
  const selectedEvents = entriesOn(selected);
  const listed = mode === "week" ? dates : dates.filter((d) => iso(d).startsWith(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`));
  const count = listed.reduce((n, d) => n + entriesOn(iso(d)).length, 0);
  const monthLabel = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  function move(amount: number) {
    const d = new Date(cursor);
    if (mode === "month") d.setMonth(d.getMonth() + amount, 1);
    else d.setDate(d.getDate() + amount * 7);
    setCursor(d);
  }
  function addEvent(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const start = timeValue(time);
    calendarStore.update((s) => ({
      ...s,
      events: [...s.events, { id: uid(), title: clean, date: selected, kind, ...(start == null ? {} : { start, end: start + 60 }) }],
    }));
    setTitle("");
    setTime("");
  }

  return (
    <div className="space-y-5 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4 px-1 pt-2">
        <div>
          <p className="dl-eyebrow">Calendar</p>
          <h1 className="dl-display mt-1 text-[40px] leading-none sm:text-[52px]">Every date, one place.</h1>
          <p className="mt-2 max-w-[560px] text-[14.5px] text-[var(--dl-ink-2)]">See your events in month or week view. Select a date to add something to it.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-full border bg-white p-1" style={{ borderColor: "var(--dl-line)" }} aria-label="Calendar view">
            {(["month", "week"] as const).map((v) => <button key={v} onClick={() => setMode(v)} aria-pressed={mode === v} className={`rounded-full px-4 py-1.5 text-[12.5px] font-semibold capitalize ${mode === v ? "bg-[var(--dl-solid)] text-white" : "text-[var(--dl-ink-2)]"}`}>{v}</button>)}
          </div>
          <button className="dl-btn dl-btn-ghost h-9 bg-white" onClick={() => { setCursor(new Date(now.getFullYear(), now.getMonth(), now.getDate())); setSelected(today); }}>Today</button>
        </div>
      </header>

      <section className="dl-card min-w-0 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button className="flex h-9 w-9 items-center justify-center rounded-full border hover:bg-[var(--dl-surface-2)]" style={{ borderColor: "var(--dl-line)" }} onClick={() => move(-1)} aria-label={`Previous ${mode}`}><ChevronLeft className="h-4 w-4" /></button>
            <button className="flex h-9 w-9 items-center justify-center rounded-full border hover:bg-[var(--dl-surface-2)]" style={{ borderColor: "var(--dl-line)" }} onClick={() => move(1)} aria-label={`Next ${mode}`}><ChevronRight className="h-4 w-4" /></button>
            <h2 className="dl-display ml-1 text-[24px]">{mode === "week" ? `Week of ${startOfWeek(cursor).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : monthLabel}</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((item) => {
              const on = visible.includes(item.id);
              return <button key={item.id} onClick={() => setVisible((v) => on ? v.filter((x) => x !== item.id) : [...v, item.id])} aria-pressed={on} className="flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-semibold" style={{ borderColor: on ? "transparent" : "var(--dl-line)", background: on ? TONE[item.tone].soft : "transparent", color: TONE[item.tone].ink }}><span className="h-1.5 w-1.5 rounded-full" style={{ background: TONE[item.tone].ink }} />{item.label}</button>;
            })}
          </div>
        </div>

        <div className={`grid grid-cols-7 gap-1.5 ${mode === "week" ? "" : ""}`}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <p key={d} className="pb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--dl-ink-3)] sm:text-[11px]">{d}</p>)}
          {dates.map((date) => {
            const key = iso(date);
            const events = entriesOn(key);
            const inMonth = date.getMonth() === cursor.getMonth();
            const chosen = key === selected;
            return <button key={key} onClick={() => { setSelected(key); if (!inMonth) setCursor(new Date(date)); }} aria-pressed={chosen} aria-label={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${events.length} events`} className={`group flex min-h-[66px] min-w-0 flex-col rounded-[12px] border p-1.5 text-left transition-colors sm:min-h-[105px] sm:p-2 ${chosen ? "ring-2 ring-[var(--dl-primary)]" : "hover:bg-[var(--dl-surface-2)]"}`} style={{ borderColor: chosen ? "var(--dl-primary)" : "var(--dl-line)", background: key === today ? "var(--dl-primary-soft)" : "var(--dl-surface)", opacity: mode === "month" && !inMonth ? 0.46 : 1 }}>
              <span className="flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-semibold" style={{ color: key === today ? "var(--dl-primary)" : "var(--dl-ink)" }}>{date.getDate()}</span>
              <span className="mt-1 hidden w-full flex-col gap-1 sm:flex">
                {events.slice(0, 3).map((event) => <span key={event.id} className="truncate rounded-md px-1 py-0.5 text-[10px] font-medium" style={{ color: TONE[KIND_TONE[event.kind]].ink, background: TONE[KIND_TONE[event.kind]].soft }}>{event.title}</span>)}
                {events.length > 3 && <span className="px-1 text-[10px] text-[var(--dl-ink-3)]">+{events.length - 3} more</span>}
              </span>
              <span className="mt-1 flex flex-wrap justify-center gap-1 sm:hidden">{events.slice(0, 4).map((event) => <span key={event.id} className="h-1.5 w-1.5 rounded-full" style={{ background: TONE[KIND_TONE[event.kind]].ink }} />)}</span>
            </button>;
          })}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
        <section className="dl-card p-5 sm:p-6">
          <div className="mb-4 flex items-start gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: TONE.blue.soft, color: TONE.blue.ink }}><CalendarDays className="h-[18px] w-[18px]" /></span><div><h2 className="dl-display text-[22px]">{new Date(`${selected}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h2><p className="text-[12.5px] text-[var(--dl-ink-3)]">{selectedEvents.length ? `${selectedEvents.length} item${selectedEvents.length === 1 ? "" : "s"}` : "No events scheduled"}</p></div></div>
          {selectedEvents.length ? <div className="divide-y" style={{ borderColor: "var(--dl-line)" }}>{selectedEvents.map((event) => <div key={event.id} className="flex items-center gap-3 py-3"><span className="h-9 w-1 shrink-0 rounded-full" style={{ background: TONE[KIND_TONE[event.kind]].ink }} /><div className="min-w-0 flex-1"><p className="truncate text-[13.5px] font-semibold">{event.title}</p><p className="text-[12px] text-[var(--dl-ink-3)]">{timeLabel(event.start)} · {KINDS.find((k) => k.id === event.kind)?.label}{event.weekly ? " · Weekly" : ""}</p></div><button className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dl-ink-3)] hover:bg-[var(--dl-surface-2)] hover:text-[var(--dl-coral)]" aria-label={`Delete ${event.title}`} onClick={() => calendarStore.update((s) => ({ ...s, events: s.events.filter((x) => x.id !== event.id) }))}><Trash2 className="h-4 w-4" /></button></div>)}</div> : <p className="rounded-xl bg-[var(--dl-surface-2)] p-4 text-[13px] text-[var(--dl-ink-3)]">Nothing on this date yet. Add an event using the form.</p>}
        </section>

        <section className="dl-card p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: TONE.violet.soft, color: TONE.violet.ink }}><Plus className="h-[18px] w-[18px]" /></span><div><h2 className="dl-display text-[22px]">Add event</h2><p className="text-[12.5px] text-[var(--dl-ink-3)]">For {new Date(`${selected}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</p></div></div>
          <form onSubmit={addEvent} className="space-y-2.5">
            <input className="dl-input h-10 w-full" placeholder="Event title" aria-label="Event title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="grid grid-cols-2 gap-2"><select className="dl-input dl-select h-10" aria-label="Event category" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select><select className="dl-input dl-select h-10" aria-label="Event start time" value={time} onChange={(e) => setTime(e.target.value)}><option value="">All day</option>{Array.from({ length: 35 }, (_, i) => { const value = 6 * 60 + i * 30; const label = `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`; return <option key={label} value={label}>{label}</option>; })}</select></div>
            <button className="dl-btn dl-btn-primary h-10 w-full" disabled={!title.trim()}><Plus className="h-4 w-4" /> Add event</button>
          </form>
        </section>
      </div>
      <p className="px-1 text-[12px] text-[var(--dl-ink-3)]">{count} visible event{count === 1 ? "" : "s"} in this {mode}. Events are saved on this device.</p>
    </div>
  );
}
