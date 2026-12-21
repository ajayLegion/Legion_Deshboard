"use client";

import { useState } from "react";
import { ArrowUpRight, Bell, Check, CircleDollarSign, Plus, Receipt, Trash2, Wallet } from "lucide-react";
import { CATS, CURRENCY, daysUntil, isPaid, monthByCat, monthKey, money, moneyDateKey, moneyStore, nextDue, recordSpend, spentToday, type Bill, type Cat, type Jar } from "./data/money";
import { TONE, uid, type Tone } from "./store";

const CAT_ORDER: Cat[] = ["home", "food", "fun", "shopping", "transport", "health"];
const nowTime = (date: Date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
const dateAt = (date: Date, offset: number) => { const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset); return d; };
const dayKey = (date: Date) => date.toLocaleDateString(undefined, { weekday: "short" });
const dateMonth = (date: Date) => date.toLocaleDateString(undefined, { month: "short" });

export default function MoneyPage({ now }: { now: Date }) {
  const state = moneyStore.use() ?? moneyStore.get();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<Cat>("food");
  const [billName, setBillName] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billDay, setBillDay] = useState("");
  const [billKind, setBillKind] = useState<Bill["kind"]>("bill");
  const [jarName, setJarName] = useState("");
  const [jarGoal, setJarGoal] = useState("");
  const [jarMonthly, setJarMonthly] = useState("");
  const [contribution, setContribution] = useState<Record<string, string>>({});
  const [selectedDate, setSelectedDate] = useState(moneyDateKey(now));

  const spend = spentToday(state, moneyDateKey(now));
  const todaySpends = state.spends.filter((x) => !x.date || x.date === moneyDateKey(now));
  const todayByCat = todaySpends.reduce<Record<Cat, number>>((totals, item) => ({ ...totals, [item.cat]: totals[item.cat] + item.amount }), { food: 0, transport: 0, fun: 0, home: 0, health: 0, shopping: 0 });
  const byCat = monthByCat(state, monthKey(now));
  const monthlySpend = Object.values(byCat).reduce((sum, n) => sum + n, 0);
  const dailyLeft = Math.max(0, state.dailyBudget - spend);
  const dailyPct = state.dailyBudget > 0 ? Math.min(100, spend / state.dailyBudget * 100) : 0;
  const categories = CAT_ORDER.filter((cat) => byCat[cat] > 0);
  const largest = categories.reduce<Cat | null>((big, cat) => !big || byCat[cat] > byCat[big] ? cat : big, null);
  const goalsTotal = state.jars.reduce((n, jar) => n + jar.goal, 0);
  const savingsTotal = state.jars.reduce((n, jar) => n + Math.min(jar.saved, jar.goal), 0);
  const savingsPct = goalsTotal ? Math.round(Math.min(1, savingsTotal / goalsTotal) * 100) : 0;
  const upcomingBills = [...state.bills].sort((a, b) => daysUntil(a.day, now) - daysUntil(b.day, now));
  const nextUnpaidBill = upcomingBills.find((bill) => !isPaid(bill, now));
  const billMonthTotal = state.bills.reduce((n, bill) => n + bill.amount, 0);
  const subscriptions = state.bills.filter((b) => b.kind === "sub").reduce((n, bill) => n + bill.amount, 0);
  const days = Array.from({ length: 21 }, (_, i) => dateAt(now, i));
  const history = state.months.slice(-6);
  const historyMax = Math.max(state.monthBudget, ...history.map((x) => x.spent), 1);
  const monthName = now.toLocaleDateString(undefined, { month: "long" });

  function logSpend(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (!label.trim() || !Number.isFinite(value) || value <= 0) return;
    recordSpend({ id: uid(), label: label.trim(), amount: value, cat: category, at: nowTime(now), date: moneyDateKey(now) });
    setLabel(""); setAmount("");
  }
  function addBill(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(billAmount);
    const dueDay = Number(billDay);
    if (!billName.trim() || !Number.isFinite(value) || value <= 0 || !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return;
    const tone: Tone = billKind === "sub" ? "violet" : "blue";
    moneyStore.update((s) => ({ ...s, bills: [...s.bills, { id: uid(), name: billName.trim(), amount: value, day: dueDay, tone, kind: billKind, paidMonth: null }] }));
    setBillName(""); setBillAmount(""); setBillDay("");
  }
  function addJar(e: React.FormEvent) {
    e.preventDefault();
    const goal = Number(jarGoal);
    if (!jarName.trim() || !Number.isFinite(goal) || goal <= 0) return;
    const tones: Tone[] = ["sky", "violet", "green", "coral", "blue", "sun"];
    moneyStore.update((s) => ({ ...s, jars: [...s.jars, { id: uid(), name: jarName.trim(), goal, saved: 0, monthly: Math.max(0, Number(jarMonthly) || 0), tone: tones[s.jars.length % tones.length], emoji: "✦" }] }));
    setJarName(""); setJarGoal(""); setJarMonthly("");
  }
  function contribute(jar: Jar, value: number) {
    if (!Number.isFinite(value) || value <= 0) return;
    moneyStore.update((s) => ({ ...s, jars: s.jars.map((x) => x.id === jar.id ? { ...x, saved: x.saved + value } : x) }));
    setContribution((s) => ({ ...s, [jar.id]: "" }));
  }
  function togglePaid(bill: Bill) {
    const paid = isPaid(bill, now);
    moneyStore.update((s) => ({ ...s, bills: s.bills.map((x) => x.id === bill.id ? { ...x, paidMonth: paid ? null : monthKey(nextDue(x.day, now)) } : x) }));
  }
  function deleteSpend(id: string) {
    const item = state.spends.find((x) => x.id === id);
    if (!item) return;
    moneyStore.update((s) => {
      const month = (item.date ? new Date(`${item.date}T12:00:00`) : now).toLocaleDateString(undefined, { month: "short" });
      return { ...s, spends: s.spends.filter((x) => x.id !== id), months: s.months.map((x) => x.m === month ? { ...x, spent: Math.max(0, x.spent - item.amount) } : x) };
    });
  }

  return (
    <div className="space-y-5 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-5 px-1 pt-2 sm:pt-4">
        <div className="min-w-0"><p className="dl-eyebrow">Money</p><h1 className="dl-display mt-1 text-[40px] leading-[1.02] sm:text-[52px]">Every coin, calmly counted.</h1><p className="mt-3 max-w-[650px] text-[14.5px] leading-relaxed text-[var(--dl-ink-2)]">This month at a glance, today’s spend inside its budget, bills before they surprise you, then a jar for each dream.</p></div>
        <div className="flex items-center gap-3 rounded-[24px] border bg-white px-4 py-3 shadow-sm" style={{ borderColor: "var(--dl-line)" }}><span className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: TONE.green.soft, color: TONE.green.ink }}><Wallet className="h-5 w-5" /></span><div><p className="text-[14px]"><strong>{savingsPct}%</strong> of all goals saved</p><p className="text-[12px] text-[var(--dl-ink-3)]">{nextUnpaidBill ? `Next bill: ${nextUnpaidBill.name}, in ${daysUntil(nextUnpaidBill.day, now)}d` : "No upcoming bills yet"}</p></div></div>
      </header>

      <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="dl-card flex min-w-0 flex-col p-5 sm:p-6">
          <CardHeading tone="violet" icon={<CircleDollarSign className="h-5 w-5" />} title={`Where ${monthName} went`} subtitle={`${money(monthlySpend)}${state.monthBudget ? ` of ${money(state.monthBudget)} budget` : " spent so far"} · category breakdown`} />
          <div className="grid flex-1 items-center gap-4 py-5 sm:grid-cols-[minmax(170px,0.9fr)_minmax(0,1.1fr)]">
            <div className="relative mx-auto aspect-square w-full max-w-[250px]">
              <svg viewBox="0 0 220 220" className="h-full w-full -rotate-90" aria-label="Monthly spending by category">
                <circle cx="110" cy="110" r="78" fill="none" stroke="var(--dl-track)" strokeWidth="25" />
                {categories.length > 0 && <DonutSegments categories={categories} values={byCat} total={monthlySpend} />}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center"><span className="text-[11px] font-semibold text-[var(--dl-ink-3)]">This month</span><span className="dl-display text-[31px] leading-tight">{money(monthlySpend)}</span><span className="text-[11.5px] text-[var(--dl-ink-3)]">{state.monthBudget ? `${money(state.monthBudget)} budget` : "No budget set"}</span></div>
            </div>
            <div className="space-y-3">{categories.length ? categories.map((cat) => <div key={cat} className="flex items-center gap-2.5 text-[13px]"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CATS[cat].color }} /><span className="flex-1">{CATS[cat].label}</span><span className="tabular-nums text-[var(--dl-ink-2)]">{money(byCat[cat])}</span></div>) : <Empty>No spending logged this month. Your category breakdown will appear here.</Empty>}</div>
          </div>
          <div className="grid grid-cols-3 gap-2 border-t pt-3" style={{ borderColor: "var(--dl-line)" }}><SmallMetric label="Biggest" value={largest ? `${Math.round(byCat[largest] / monthlySpend * 100)}%` : "—"} note={largest ? CATS[largest].label : "No spending yet"} tone="sun" /><SmallMetric label="Left" value={state.monthBudget ? money(Math.max(0, state.monthBudget - monthlySpend)) : "—"} note="this month" tone="green" /><SmallMetric label="Per day" value={state.dailyBudget ? money(state.dailyBudget) : "—"} note="daily budget" tone="blue" /></div>
        </section>

        <section className="dl-card flex min-w-0 flex-col p-5 sm:p-6">
          <CardHeading tone="coral" icon={<Receipt className="h-5 w-5" />} title="Today's spend" subtitle={`${money(spend, 2)} spent${state.dailyBudget ? ` of ${money(state.dailyBudget)} a day` : " · set a daily budget below"}`} />
          <div className="my-3 rounded-[20px] p-4 sm:p-5" style={{ background: "var(--dl-soft-green)" }}><div className="flex items-end justify-between gap-3"><div><p className="text-[13px] font-semibold" style={{ color: TONE.green.ink }}>Left to spend today</p><p className="dl-display mt-1 text-[42px] leading-none">{state.dailyBudget ? money(dailyLeft) : "—"}</p></div><p className="pb-1 text-right text-[11.5px] text-[var(--dl-ink-3)]">{state.dailyBudget ? `${Math.round(dailyPct)}%\nused` : "budget\nnot set"}</p></div><div className="mt-4 flex h-2 overflow-hidden rounded-full bg-white">{CAT_ORDER.map((cat) => <span key={cat} style={{ width: `${spend ? todayByCat[cat] / spend * 100 : 0}%`, background: CATS[cat].color }} />)}</div></div>
          <form onSubmit={logSpend} className="grid grid-cols-[90px_minmax(0,1fr)_auto] gap-2"><label className="sr-only" htmlFor="money-amount">Amount</label><input id="money-amount" className="dl-input h-10 min-w-0" type="number" min="0.01" step="0.01" placeholder={`${CURRENCY}0.00`} value={amount} onChange={(e) => setAmount(e.target.value)} /><label className="sr-only" htmlFor="money-label">Purchase description</label><input id="money-label" className="dl-input h-10 min-w-0" placeholder="What was it?" value={label} onChange={(e) => setLabel(e.target.value)} /><button className="dl-btn dl-btn-primary h-10 px-4" disabled={!label.trim() || Number(amount) <= 0}>Log</button>
            <div className="col-span-3 flex flex-wrap gap-1.5">{CAT_ORDER.map((cat) => <button type="button" key={cat} onClick={() => setCategory(cat)} aria-pressed={category === cat} className="rounded-full border px-2.5 py-1 text-[11.5px] font-semibold" style={{ borderColor: category === cat ? "transparent" : "var(--dl-line)", color: category === cat ? "white" : "var(--dl-ink-2)", background: category === cat ? CATS[cat].color : "var(--dl-surface-2)" }}><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full" style={{ background: category === cat ? "white" : CATS[cat].color }} />{CATS[cat].label}</button>)}</div>
          </form>
          <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--dl-line)" }}><div className="mb-1 flex items-center justify-between"><p className="dl-eyebrow">Receipts</p><span className="text-[11.5px] text-[var(--dl-ink-3)]">{todaySpends.length} today</span></div>{todaySpends.length ? <div className="max-h-44 divide-y overflow-y-auto" style={{ borderColor: "var(--dl-line)" }}>{[...todaySpends].reverse().map((item) => <div key={item.id} className="flex items-center gap-2.5 py-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold" style={{ color: CATS[item.cat].color, background: `${CATS[item.cat].color}1d` }}>{CATS[item.cat].label[0]}</span><span className="min-w-0 flex-1"><span className="block truncate text-[12.5px] font-semibold">{item.label}</span><span className="block text-[11px] text-[var(--dl-ink-3)]">{item.at} · {CATS[item.cat].label}</span></span><span className="text-[12.5px] font-semibold">−{money(item.amount, 2)}</span><button onClick={() => deleteSpend(item.id)} aria-label={`Delete ${item.label}`} className="ml-1 text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div> : <Empty>No receipts yet today. Log a spend above to start the list.</Empty>}</div>
        </section>
      </div>

      <section className="dl-card p-5 sm:p-6">
        <CardHeading tone="sun" icon={<Bell className="h-5 w-5" />} title="Bills & subscriptions" subtitle={`${money(billMonthTotal)} a month${subscriptions ? ` · subscriptions ${money(subscriptions)}` : ""}`} />
        <div className="dl-scroll dl-hscroll -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-2">{days.map((date) => { const key = moneyDateKey(date); const scheduled = state.bills.filter((b) => b.day === date.getDate()); const selected = key === selectedDate; return <button key={key} onClick={() => setSelectedDate(key)} aria-pressed={selected} className="flex h-[76px] min-w-[54px] shrink-0 flex-col items-center justify-center gap-1 rounded-[16px] border px-2" style={{ borderColor: selected ? "var(--dl-primary)" : "var(--dl-line)", background: selected ? "var(--dl-primary)" : scheduled.length ? "var(--dl-soft-sun)" : "var(--dl-surface)", color: selected ? "white" : "var(--dl-ink-2)" }}><span className="text-[10px] font-semibold">{dayKey(date)}</span><span className="text-[17px] font-bold leading-none">{date.getDate()}</span>{scheduled.length > 0 && <span className="h-1.5 w-1.5 rounded-full" style={{ background: selected ? "white" : TONE.sun.ink }} />}{date.getDate() === 1 && <span className="text-[9px] uppercase">{dateMonth(date)}</span>}</button>; })}</div>
        {upcomingBills.length ? <div className="grid gap-x-4 md:grid-cols-2 xl:grid-cols-3">{upcomingBills.map((bill) => { const paid = isPaid(bill, now); return <div key={bill.id} className="flex min-w-0 items-center gap-3 border-t py-3" style={{ borderColor: "var(--dl-line)" }}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[14px] font-bold" style={{ background: TONE[bill.tone].soft, color: TONE[bill.tone].ink }}>{bill.kind === "sub" ? <CircleDollarSign className="h-4 w-4" /> : bill.name.slice(0, 1).toUpperCase()}</span><span className="min-w-0 flex-1"><span className={`block truncate text-[13px] font-semibold ${paid ? "text-[var(--dl-ink-3)] line-through" : ""}`}>{bill.name}</span><span className="block truncate text-[11.5px] text-[var(--dl-ink-3)]">{paid ? "Paid for this cycle" : `Due in ${daysUntil(bill.day, now)} days`} · {money(bill.amount)}</span></span><button className={`dl-btn h-8 shrink-0 px-2.5 text-[10.5px] ${paid ? "dl-btn-ghost" : "dl-btn-primary"}`} onClick={() => togglePaid(bill)}>{paid ? <><Check className="h-3 w-3" /> Paid</> : "Mark paid"}</button><button onClick={() => moneyStore.update((s) => ({ ...s, bills: s.bills.filter((x) => x.id !== bill.id) }))} aria-label={`Delete ${bill.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button></div>; })}</div> : <Empty>No bills or subscriptions yet. Add one below to see its upcoming due date.</Empty>}
        <form onSubmit={addBill} className="mt-3 grid gap-2 border-t pt-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(100px,0.7fr)_100px_130px_auto]" style={{ borderColor: "var(--dl-line)" }}><input className="dl-input h-9 min-w-0" placeholder="Bill or subscription" value={billName} onChange={(e) => setBillName(e.target.value)} aria-label="Bill name" /><input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Amount" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} aria-label="Bill amount" /><input className="dl-input h-9 min-w-0" type="number" min="1" max="31" placeholder="Due day" value={billDay} onChange={(e) => setBillDay(e.target.value)} aria-label="Bill due day of month" /><select className="dl-input dl-select h-9" value={billKind} onChange={(e) => setBillKind(e.target.value as Bill["kind"])} aria-label="Bill type"><option value="bill">Bill</option><option value="sub">Subscription</option></select><button className="dl-btn dl-btn-ghost h-9" disabled={!billName.trim() || Number(billAmount) <= 0 || Number(billDay) < 1 || Number(billDay) > 31}><Plus className="h-3.5 w-3.5" /> Add bill</button></form>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3 px-1"><div><p className="dl-eyebrow">Savings goals</p><h2 className="dl-display mt-1 text-[28px]">A jar for each dream.</h2></div><a href="#plans" className="flex items-center gap-1 text-[12px] font-semibold text-[var(--dl-primary)]">View plans <ArrowUpRight className="h-3.5 w-3.5" /></a></div>
        {state.jars.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{state.jars.map((jar) => { const pct = jar.goal > 0 ? Math.min(100, jar.saved / jar.goal * 100) : 0; return <div key={jar.id} className="dl-card flex min-w-0 flex-col p-5"><div className="flex items-start justify-between gap-2"><div className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: TONE[jar.tone].soft, color: TONE[jar.tone].ink }}><Wallet className="h-5 w-5" /></span><div className="min-w-0"><h3 className="dl-display truncate text-[21px]">{jar.name}</h3><p className="text-[11.5px] text-[var(--dl-ink-3)]">{jar.monthly ? `${money(jar.monthly)} / month` : "Savings goal"}</p></div></div><span className="text-[14px] font-bold" style={{ color: TONE[jar.tone].ink }}>{Math.round(pct)}%</span></div><div className="relative mt-4 flex h-[145px] items-end justify-center overflow-hidden rounded-[20px]" style={{ background: TONE[jar.tone].soft }}><SavingsJar pct={pct} tone={jar.tone} saved={jar.saved} goal={jar.goal} /></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--dl-track)]"><div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: TONE[jar.tone].ink }} /></div><div className="mt-2 flex justify-between text-[12px]"><span><strong>{money(jar.saved)}</strong> of {money(jar.goal)}</span><button onClick={() => moneyStore.update((s) => ({ ...s, jars: s.jars.filter((x) => x.id !== jar.id) }))} aria-label={`Delete ${jar.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button></div><div className="mt-3 grid grid-cols-3 gap-1.5"><button className="dl-btn dl-btn-ghost h-8 px-1 text-[11px]" onClick={() => contribute(jar, 25)}>+{money(25)}</button><button className="dl-btn dl-btn-ghost h-8 px-1 text-[11px]" onClick={() => contribute(jar, 100)}>+{money(100)}</button><button className="dl-btn dl-btn-primary h-8 px-1 text-[11px]" disabled={!jar.monthly} onClick={() => contribute(jar, jar.monthly)}><Plus className="h-3 w-3" /> {money(jar.monthly)}</button></div><div className="mt-2 flex gap-1.5"><input className="dl-input h-8 min-w-0 flex-1" type="number" min="0.01" step="0.01" placeholder="Other amount" value={contribution[jar.id] ?? ""} onChange={(e) => setContribution((s) => ({ ...s, [jar.id]: e.target.value }))} aria-label={`Contribution to ${jar.name}`} /><button className="dl-btn dl-btn-ghost h-8 px-3" disabled={Number(contribution[jar.id]) <= 0} onClick={() => contribute(jar, Number(contribution[jar.id]))}>Add</button></div></div>; })}</div> : <div className="dl-card p-5"><Empty>No savings goals yet. Add a jar below to start tracking a goal.</Empty></div>}
        <form onSubmit={addJar} className="dl-card mt-4 grid gap-2 p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(100px,0.8fr)_minmax(100px,0.8fr)_auto]"><input className="dl-input h-9 min-w-0" placeholder="Savings goal" value={jarName} onChange={(e) => setJarName(e.target.value)} aria-label="Savings goal name" /><input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Target amount" value={jarGoal} onChange={(e) => setJarGoal(e.target.value)} aria-label="Savings goal target" /><input className="dl-input h-9 min-w-0" type="number" min="0" step="0.01" placeholder="Monthly contribution (optional)" value={jarMonthly} onChange={(e) => setJarMonthly(e.target.value)} aria-label="Monthly contribution" /><button className="dl-btn dl-btn-primary h-9" disabled={!jarName.trim() || Number(jarGoal) <= 0}><Plus className="h-3.5 w-3.5" /> Add jar</button></form>
      </section>

      <section className="dl-card p-5 sm:p-6">
        <CardHeading tone="sky" icon={<CircleDollarSign className="h-5 w-5" />} title="Six months of spending" subtitle={history.length ? `Averaging ${money(history.reduce((sum, x) => sum + x.spent, 0) / history.length)} a month` : "Spending history will build as you log receipts"} />
        {history.length ? <div className="relative mt-5 h-[230px] overflow-hidden"><div className="absolute inset-0 flex flex-col justify-between">{[0, 1, 2, 3].map((i) => <div key={i} className="border-t border-[var(--dl-line)]" />)}</div><svg viewBox="0 0 600 200" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><defs><linearGradient id="moneyLine" x1="0" x2="1"><stop stopColor="#3654ed" /><stop offset="1" stopColor="#a24cf4" /></linearGradient></defs>{state.monthBudget > 0 && <line x1="0" x2="600" y1={200 - state.monthBudget / historyMax * 180} y2={200 - state.monthBudget / historyMax * 180} stroke="#e5486a" strokeWidth="2" strokeDasharray="7 6" />}{history.length > 1 && <polyline points={history.map((m, i) => `${history.length === 1 ? 300 : i * 600 / (history.length - 1)},${200 - m.spent / historyMax * 180}`).join(" ")} fill="none" stroke="url(#moneyLine)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}{history.map((m, i) => <circle key={i} cx={history.length === 1 ? 300 : i * 600 / (history.length - 1)} cy={200 - m.spent / historyMax * 180} r="5" fill="white" stroke="#6d57ee" strokeWidth="3" />)}</svg><div className="absolute inset-x-0 bottom-0 flex justify-between">{history.map((m, i) => <span key={`${m.m}-${i}`} className="text-[10px] text-[var(--dl-ink-3)]">{m.m}</span>)}</div></div> : <Empty>No monthly history yet. Once you log spending, this chart will show how each month compares.</Empty>}
        <div className="mt-4 grid max-w-xl grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-3" style={{ borderColor: "var(--dl-line)" }}><label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Daily budget<input className="dl-input mt-1 h-9 w-full text-[13px]" type="number" min="0" step="1" value={state.dailyBudget || ""} placeholder="Set daily budget" onChange={(e) => moneyStore.update((s) => ({ ...s, dailyBudget: Math.max(0, Number(e.target.value) || 0) }))} /></label><label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Monthly budget<input className="dl-input mt-1 h-9 w-full text-[13px]" type="number" min="0" step="1" value={state.monthBudget || ""} placeholder="Set monthly budget" onChange={(e) => moneyStore.update((s) => ({ ...s, monthBudget: Math.max(0, Number(e.target.value) || 0) }))} /></label><div className="hidden items-end text-[11px] text-[var(--dl-ink-3)] sm:flex">{state.monthBudget ? `Budget ${money(state.monthBudget)}` : "Set a budget to compare"}</div></div>
      </section>
    </div>
  );
}

function DonutSegments({ categories, values, total }: { categories: Cat[]; values: Record<Cat, number>; total: number }) {
  const circumference = 2 * Math.PI * 78;
  let offset = 0;
  return <>{categories.map((cat) => { const length = total > 0 ? values[cat] / total * circumference : 0; const dashOffset = -offset; offset += length; return <circle key={cat} cx="110" cy="110" r="78" fill="none" stroke={CATS[cat].color} strokeWidth="25" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={dashOffset} />; })}</>;
}
function SavingsJar({ pct, tone, saved, goal }: { pct: number; tone: Tone; saved: number; goal: number }) {
  const waterHeight = Math.max(0, Math.min(100, pct));
  return <div className="relative mb-2 flex h-[125px] w-[94px] flex-col items-center">
    <div className="z-10 h-4 w-[70px] rounded-md" style={{ background: TONE[tone].ink, boxShadow: "0 4px 8px rgba(14,21,48,.13)" }} />
    <div className="relative -mt-1 flex h-[106px] w-[76px] items-end justify-center overflow-hidden rounded-b-[28px] rounded-t-[16px] border-[3px] border-white/80 bg-white/55 shadow-sm">
      <div className="absolute inset-x-0 bottom-0 transition-[height]" style={{ height: `${waterHeight}%`, background: TONE[tone].ink, opacity: 0.75 }} />
      <div className="relative z-10 mb-7 rounded-lg bg-white/90 px-2 py-1 text-center shadow-sm"><span className="block text-[10px] font-bold leading-tight">{money(saved)}</span><span className="block text-[8.5px] text-[var(--dl-ink-3)]">of {money(goal)}</span></div>
      <div className="absolute bottom-1 flex gap-1">{[0, 1, 2, 3].map((n) => <span key={n} className="h-2.5 w-4 rounded-[50%] border border-amber-600/30 bg-amber-300" />)}</div>
    </div>
  </div>;
}
function CardHeading({ tone, icon, title, subtitle }: { tone: Tone; icon: React.ReactNode; title: string; subtitle: string }) {
  return <div className="mb-3 flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: TONE[tone].soft, color: TONE[tone].ink }}>{icon}</span><div className="min-w-0"><h2 className="dl-display text-[23px] leading-tight sm:text-[25px]">{title}</h2><p className="mt-0.5 text-[12.5px] text-[var(--dl-ink-2)] sm:text-[13px]">{subtitle}</p></div></div>;
}
function SmallMetric({ label, value, note, tone }: { label: string; value: string; note: string; tone: Tone }) {
  return <div className="rounded-2xl p-3" style={{ background: "var(--dl-surface-2)" }}><p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--dl-ink-3)]"><span className="h-1.5 w-1.5 rounded-full" style={{ background: TONE[tone].ink }} />{label}</p><p className="dl-display mt-1 text-[20px] leading-tight">{value}</p><p className="mt-0.5 truncate text-[10.5px] text-[var(--dl-ink-3)]">{note}</p></div>;
}
function Empty({ children }: { children: React.ReactNode }) { return <p className="rounded-xl bg-[var(--dl-surface-2)] p-3.5 text-[12.5px] text-[var(--dl-ink-3)]">{children}</p>; }
