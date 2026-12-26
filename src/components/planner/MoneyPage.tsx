"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bell, Check, CircleDollarSign, CreditCard as CreditCardIcon, Landmark, Plus, Receipt, Trash2, Wallet } from "lucide-react";
import { CATS, CURRENCY, daysUntil, isPaid, monthByCat, monthKey, money, moneyDateKey, moneyStore, nextDue, recordSpend, spentToday, type Bill, type Cat, type CreditCard, type CreditTransaction, type Jar, type Loan, type LoanInstallment } from "./data/money";
import { TONE, uid, type Tone } from "./store";

const CAT_ORDER: Cat[] = ["home", "food", "fun", "shopping", "transport", "health" , "education" ];
const nowTime = (date: Date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
const dateAt = (date: Date, offset: number) => { const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset); return d; };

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
  const [cardDraft, setCardDraft] = useState({ name: "", issuer: "", balance: "", limit: "", dueDay: "", minimumPayment: "", cycleStartDate: moneyDateKey(now), cycleDays: "30", graceDays: "15", interestRate: "" });
  const [loanDraft, setLoanDraft] = useState({ name: "", lender: "", balance: "", monthlyPayment: "", dueDay: "", interestRate: "" });
  const [showCardForm, setShowCardForm] = useState(false);
  const [showLoanForm, setShowLoanForm] = useState(false);
  const [contribution, setContribution] = useState<Record<string, string>>({});
  const [selectedDate, setSelectedDate] = useState(moneyDateKey(now));
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));

  const spend = spentToday(state, moneyDateKey(now));
  const todaySpends = state.spends.filter((x) => !x.date || x.date === moneyDateKey(now));
  const todayByCat = todaySpends.reduce<Record<Cat, number>>((totals, item) => ({ ...totals, [item.cat]: totals[item.cat] + item.amount }), { food: 0, transport: 0, fun: 0, home: 0, health: 0, shopping: 0 , education: 0 });
  const byCat = monthByCat(state, monthKey(now));
  const monthlySpend = Object.values(byCat).reduce((sum, n) => sum + n, 0);
  const categories = CAT_ORDER.filter((cat) => byCat[cat] > 0);
  const largest = categories.reduce<Cat | null>((big, cat) => !big || byCat[cat] > byCat[big] ? cat : big, null);
  const goalsTotal = state.jars.reduce((n, jar) => n + jar.goal, 0);
  const savingsTotal = state.jars.reduce((n, jar) => n + Math.min(jar.saved, jar.goal), 0);
  const savingsPct = goalsTotal ? Math.round(Math.min(1, savingsTotal / goalsTotal) * 100) : 0;
  const upcomingBills = [...state.bills].sort((a, b) => daysUntil(a.day, now) - daysUntil(b.day, now));
  const upcomingEstimates = upcomingBills.filter((bill) => daysUntil(bill.day, now) <= 20);
  const estimatedUpcomingSpend = upcomingEstimates.filter((bill) => !isPaid(bill, now)).reduce((sum, bill) => sum + bill.amount, 0);
  const nextUnpaidBill = upcomingBills.find((bill) => !isPaid(bill, now));
  const totalDebt = state.creditCards.reduce((sum, card) => sum + card.balance, 0) + state.loans.reduce((sum, loan) => sum + loan.balance, 0);
  const monthlyDebtPayments = state.creditCards.reduce((sum, card) => sum + card.minimumPayment, 0) + state.loans.reduce((sum, loan) => sum + loan.monthlyPayment, 0);
  const calendarStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1 - ((calendarMonth.getDay() + 6) % 7));
  const calendarDays = Array.from({ length: 42 }, (_, i) => dateAt(calendarStart, i));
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
  function addCreditCard(e: React.FormEvent) {
    e.preventDefault();
    const balance = Number(cardDraft.balance);
    const limit = Number(cardDraft.limit);
    const dueDay = cardDraft.dueDay ? Number(cardDraft.dueDay) : null;
    const minimumPayment = Number(cardDraft.minimumPayment) || 0;
    if (!cardDraft.name.trim() || !Number.isFinite(balance) || balance < 0 || !Number.isFinite(limit) || limit <= 0) return;
    if (dueDay !== null && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)) return;
    const card: CreditCard = { id: uid(), name: cardDraft.name.trim(), issuer: cardDraft.issuer.trim(), balance, limit, dueDay, minimumPayment, cycleStartDate: cardDraft.cycleStartDate || moneyDateKey(now), cycleDays: Math.max(1, Number(cardDraft.cycleDays) || 30), graceDays: Math.max(0, Number(cardDraft.graceDays) || 0), interestRate: Math.max(0, Number(cardDraft.interestRate) || 0), transactions: [] };
    moneyStore.update((current) => ({ ...current, creditCards: [...current.creditCards, card] }));
    setCardDraft({ name: "", issuer: "", balance: "", limit: "", dueDay: "", minimumPayment: "", cycleStartDate: moneyDateKey(now), cycleDays: "30", graceDays: "15", interestRate: "" });
    setShowCardForm(false);
  }
  function addLoan(e: React.FormEvent) {
    e.preventDefault();
    const balance = Number(loanDraft.balance);
    const monthlyPayment = Number(loanDraft.monthlyPayment) || 0;
    const dueDay = loanDraft.dueDay ? Number(loanDraft.dueDay) : null;
    const interestRate = Number(loanDraft.interestRate) || 0;
    if (!loanDraft.name.trim() || !Number.isFinite(balance) || balance < 0) return;
    if (dueDay !== null && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)) return;
    const loan: Loan = { id: uid(), name: loanDraft.name.trim(), lender: loanDraft.lender.trim(), balance, monthlyPayment, dueDay, interestRate, schedule: [] };
    moneyStore.update((current) => ({ ...current, loans: [...current.loans, loan] }));
    setLoanDraft({ name: "", lender: "", balance: "", monthlyPayment: "", dueDay: "", interestRate: "" });
    setShowLoanForm(false);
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
        <div className="min-w-0"><p className="dl-eyebrow">Money</p><h1 className="dl-display mt-1 text-[40px] leading-[1.02] sm:text-[52px]">Every coin, calmly counted.</h1><p className="mt-3 max-w-162.5 text-[14.5px] leading-relaxed text-[var(--dl-ink-2)]">Monthly spending, card cycles, loan repayments, bills and savings goals in one view.</p></div>
        <div className="flex items-center gap-3 rounded-[24px] border bg-white px-4 py-3 shadow-sm" style={{ borderColor: "var(--dl-line)" }}><span className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: TONE.green.soft, color: TONE.green.ink }}><Wallet className="h-5 w-5" /></span><div><p className="text-[14px]"><strong>{savingsPct}%</strong> of all goals saved</p><p className="text-[12px] text-[var(--dl-ink-3)]">{nextUnpaidBill ? `Next planned spend: ${nextUnpaidBill.name}, in ${daysUntil(nextUnpaidBill.day, now)}d` : "No upcoming spend planned"}</p></div></div>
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
          <div className="grid grid-cols-2 gap-2 border-t pt-3" style={{ borderColor: "var(--dl-line)" }}><SmallMetric label="Biggest" value={largest ? `${Math.round(byCat[largest] / monthlySpend * 100)}%` : "—"} note={largest ? CATS[largest].label : "No spending yet"} tone="sun" /><SmallMetric label="Left" value={state.monthBudget ? money(Math.max(0, state.monthBudget - monthlySpend)) : "—"} note="this month" tone="green" /></div>
        </section>

        <section className="dl-card flex min-w-0 flex-col p-5 sm:p-6">
          <CardHeading tone="coral" icon={<Receipt className="h-5 w-5" />} title="Today's spend" subtitle={`${money(spend, 2)} logged today · included in the monthly total`} />
          <div className="my-3 rounded-[20px] p-4 sm:p-5" style={{ background: "var(--dl-soft-green)" }}><p className="text-[13px] font-semibold" style={{ color: TONE.green.ink }}>Today&apos;s outflow</p><p className="dl-display mt-1 text-[42px] leading-none">{money(spend, 2)}</p><div className="mt-4 flex h-2 overflow-hidden rounded-full bg-white">{CAT_ORDER.map((cat) => <span key={cat} style={{ width: `${spend ? todayByCat[cat] / spend * 100 : 0}%`, background: CATS[cat].color }} />)}</div></div>
          <form onSubmit={logSpend} className="grid grid-cols-[90px_minmax(0,1fr)_auto] gap-2"><label className="sr-only" htmlFor="money-amount">Amount</label><input id="money-amount" className="dl-input h-10 min-w-0" type="number" min="0.01" step="0.01" placeholder={`${CURRENCY}0.00`} value={amount} onChange={(e) => setAmount(e.target.value)} /><label className="sr-only" htmlFor="money-label">Purchase description</label><input id="money-label" className="dl-input h-10 min-w-0" placeholder="What was it?" value={label} onChange={(e) => setLabel(e.target.value)} /><button className="dl-btn dl-btn-primary h-10 px-4" disabled={!label.trim() || Number(amount) <= 0}>Log</button>
            <div className="col-span-3 flex flex-wrap gap-1.5">{CAT_ORDER.map((cat) => <button type="button" key={cat} onClick={() => setCategory(cat)} aria-pressed={category === cat} className="rounded-full border px-2.5 py-1 text-[11.5px] font-semibold" style={{ borderColor: category === cat ? "transparent" : "var(--dl-line)", color: category === cat ? "white" : "var(--dl-ink-2)", background: category === cat ? CATS[cat].color : "var(--dl-surface-2)" }}><span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full" style={{ background: category === cat ? "white" : CATS[cat].color }} />{CATS[cat].label}</button>)}</div>
          </form>
          <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--dl-line)" }}><div className="mb-1 flex items-center justify-between"><p className="dl-eyebrow">Receipts</p><span className="text-[11.5px] text-[var(--dl-ink-3)]">{todaySpends.length} today</span></div>{todaySpends.length ? <div className="max-h-44 divide-y overflow-y-auto" style={{ borderColor: "var(--dl-line)" }}>{[...todaySpends].reverse().map((item) => <div key={item.id} className="flex items-center gap-2.5 py-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold" style={{ color: CATS[item.cat].color, background: `${CATS[item.cat].color}1d` }}>{CATS[item.cat].label[0]}</span><span className="min-w-0 flex-1"><span className="block truncate text-[12.5px] font-semibold">{item.label}</span><span className="block text-[11px] text-[var(--dl-ink-3)]">{item.at} · {CATS[item.cat].label}</span></span><span className="text-[12.5px] font-semibold">−{money(item.amount, 2)}</span><button onClick={() => deleteSpend(item.id)} aria-label={`Delete ${item.label}`} className="ml-1 text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button></div>)}</div> : <Empty>No receipts yet today. Log a spend above to start the list.</Empty>}</div>
        </section>
      </div>

      <section className="dl-card p-5 sm:p-6">
        <CardHeading tone="sun" icon={<Bell className="h-5 w-5" />} title="Upcoming spend estimate" subtitle={`${money(estimatedUpcomingSpend)} estimated  · ${upcomingEstimates.length} scheduled ${upcomingEstimates.length === 1 ? "item" : "items"}`} />
        <div className="mb-4 rounded-[20px] border p-3 sm:p-4" style={{ borderColor: "var(--dl-line)" }}>
          <div className="mb-3 flex items-center justify-between"><button type="button" className="dl-btn dl-btn-ghost h-8 w-8 px-0" aria-label="Previous month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ArrowLeft className="mx-auto h-4 w-4" /></button><p className="text-[13px] font-semibold">{calendarMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p><button type="button" className="dl-btn dl-btn-ghost h-8 w-8 px-0" aria-label="Next month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ArrowRight className="mx-auto h-4 w-4" /></button></div>
          <div className="grid grid-cols-7 text-center">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day} className="pb-2 text-[10px] font-semibold text-[var(--dl-ink-3)]">{day}</span>)}{calendarDays.map((date) => { const key = moneyDateKey(date); const inMonth = date.getMonth() === calendarMonth.getMonth(); const scheduled = inMonth && state.bills.some((bill) => bill.day === date.getDate()); const selected = key === selectedDate; return <button type="button" key={key} onClick={() => { setSelectedDate(key); if (!inMonth) setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1)); }} aria-pressed={selected} aria-label={date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })} className="relative mx-auto flex h-9 w-9 items-center justify-center rounded-full text-[12px]" style={{ background: selected ? "var(--dl-primary)" : "transparent", color: selected ? "white" : inMonth ? "var(--dl-ink)" : "var(--dl-ink-3)", opacity: inMonth ? 1 : 0.45 }}><span>{date.getDate()}</span>{scheduled && <span className="absolute bottom-1 h-1 w-1 rounded-full" style={{ background: selected ? "white" : TONE.sun.ink }} />}</button>; })}</div>
          <p className="mt-2 text-center text-[10.5px] text-[var(--dl-ink-3)]">Dots mark scheduled spend</p>
        </div>
        {upcomingEstimates.length ? <div className="grid gap-x-4 md:grid-cols-2 xl:grid-cols-3">{upcomingEstimates.map((bill) => { const paid = isPaid(bill, now); return <div key={bill.id} className="flex min-w-0 items-center gap-3 border-t py-3" style={{ borderColor: "var(--dl-line)" }}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[14px] font-bold" style={{ background: TONE[bill.tone].soft, color: TONE[bill.tone].ink }}>{bill.kind === "sub" ? <CircleDollarSign className="h-4 w-4" /> : bill.name.slice(0, 1).toUpperCase()}</span><span className="min-w-0 flex-1"><span className={`block truncate text-[13px] font-semibold ${paid ? "text-[var(--dl-ink-3)] line-through" : ""}`}>{bill.name}</span><span className="block truncate text-[11.5px] text-[var(--dl-ink-3)]">{paid ? "Paid for this cycle" : `Due in ${daysUntil(bill.day, now)} days`} · {money(bill.amount)} estimate</span></span><button className={`dl-btn h-8 shrink-0 px-2.5 text-[10.5px] ${paid ? "dl-btn-ghost" : "dl-btn-primary"}`} onClick={() => togglePaid(bill)}>{paid ? <><Check className="h-3 w-3" /> Paid</> : "Mark paid"}</button><button onClick={() => moneyStore.update((s) => ({ ...s, bills: s.bills.filter((x) => x.id !== bill.id) }))} aria-label={`Delete ${bill.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button></div>; })}</div> : <Empty>No scheduled spending in the next 21 days. Add an estimate below to include it in your forecast.</Empty>}
        <form onSubmit={addBill} className="mt-3 grid gap-2 border-t pt-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(100px,0.7fr)_100px_130px_auto]" style={{ borderColor: "var(--dl-line)" }}><input className="dl-input h-9 min-w-0" placeholder="Recurring expense" value={billName} onChange={(e) => setBillName(e.target.value)} aria-label="Recurring expense name" /><input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Estimated amount" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} aria-label="Estimated amount" /><input className="dl-input h-9 min-w-0" type="number" min="1" max="31" placeholder="Due day" value={billDay} onChange={(e) => setBillDay(e.target.value)} aria-label="Due day of month" /><select className="dl-input dl-select h-9" value={billKind} onChange={(e) => setBillKind(e.target.value as Bill["kind"])} aria-label="Estimate type"><option value="bill">Recurring</option><option value="sub">Subscription</option></select><button className="dl-btn dl-btn-ghost h-9" disabled={!billName.trim() || Number(billAmount) <= 0 || Number(billDay) < 1 || Number(billDay) > 31}><Plus className="h-3.5 w-3.5" /> Add estimate</button></form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <CardHeading tone="blue" icon={<CreditCardIcon className="h-5 w-5" />} title="Credit cards & loans" subtitle={`${money(totalDebt)} outstanding${monthlyDebtPayments ? ` · ${money(monthlyDebtPayments)} minimum payments / month` : " · add your accounts below"}`} />
          <div className="flex shrink-0 gap-2">
            <button type="button" className="dl-btn dl-btn-ghost h-9 px-3 text-xs" onClick={() => setShowCardForm(true)}><Plus className="h-3.5 w-3.5" /> Add credit card</button>
            <button type="button" className="dl-btn dl-btn-ghost h-9 px-3 text-xs" onClick={() => setShowLoanForm(true)}><Plus className="h-3.5 w-3.5" /> Add loan</button>
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border p-4" style={{ borderColor: "var(--dl-line)" }}>
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><CreditCardIcon className="h-4 w-4 text-[var(--dl-primary)]" />Credit cards</h3>
            {state.creditCards.length ? <div className="mb-3 divide-y" style={{ borderColor: "var(--dl-line)" }}>{state.creditCards.map((card) => <CreditCardRow key={card.id} card={card} onUpdate={(updated) => moneyStore.update((s) => ({ ...s, creditCards: s.creditCards.map((x) => x.id === card.id ? updated : x) }))} onTransaction={(transaction) => {
              const delta = transaction.type === "payment" ? -transaction.amount : transaction.amount;
              const updated = { ...card, balance: Math.max(0, card.balance + delta), transactions: [...(card.transactions ?? []), transaction] };
              moneyStore.update((s) => ({ ...s, creditCards: s.creditCards.map((x) => x.id === card.id ? updated : x) }));
              if (transaction.type !== "payment") recordSpend({ id: uid(), label: `${card.name}: ${transaction.note || transaction.type}`, amount: transaction.amount, cat: transaction.category ?? (transaction.type === "purchase" ? "shopping" : "home"), at: nowTime(now), date: transaction.date });
            }} onDelete={() => moneyStore.update((s) => ({ ...s, creditCards: s.creditCards.filter((x) => x.id !== card.id) }))} />)}</div> : <Empty>No credit cards added yet. Their purchases and statement charges can be included in monthly spend.</Empty>}
          </div>
          <div className="rounded-2xl border p-4" style={{ borderColor: "var(--dl-line)" }}>
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><Landmark className="h-4 w-4 text-[var(--dl-primary)]" />Loans</h3>
            {state.loans.length ? <div className="mb-3 divide-y" style={{ borderColor: "var(--dl-line)" }}>{state.loans.map((loan) => <LoanRow key={loan.id} loan={loan} onUpdate={(updated) => moneyStore.update((s) => ({ ...s, loans: s.loans.map((x) => x.id === loan.id ? updated : x) }))} onPayment={(installment) => recordSpend({ id: uid(), label: `${loan.name} repayment`, amount: installment.amount, cat: "home", at: nowTime(now), date: moneyDateKey(now) })} onDelete={() => moneyStore.update((s) => ({ ...s, loans: s.loans.filter((x) => x.id !== loan.id) }))} />)}</div> : <Empty>Add a loan to set repayment dates and record each installment in monthly spending.</Empty>}
          </div>
        </div>
      </section>

      {showCardForm && <AccountModal title="Add credit card" onClose={() => setShowCardForm(false)}><form onSubmit={addCreditCard} className="grid gap-3 sm:grid-cols-2">
        <input className="dl-input h-10 min-w-0" placeholder="Card name" aria-label="Credit card name" value={cardDraft.name} onChange={(e) => setCardDraft((s) => ({ ...s, name: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" placeholder="Bank / issuer" aria-label="Credit card issuer" value={cardDraft.issuer} onChange={(e) => setCardDraft((s) => ({ ...s, issuer: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Current balance" aria-label="Credit card balance" value={cardDraft.balance} onChange={(e) => setCardDraft((s) => ({ ...s, balance: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" type="number" min="0.01" step="0.01" placeholder="Credit limit" aria-label="Credit limit" value={cardDraft.limit} onChange={(e) => setCardDraft((s) => ({ ...s, limit: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" type="number" min="1" max="31" placeholder="Due day (optional)" aria-label="Card due day of month" value={cardDraft.dueDay} onChange={(e) => setCardDraft((s) => ({ ...s, dueDay: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Minimum payment" aria-label="Card minimum payment" value={cardDraft.minimumPayment} onChange={(e) => setCardDraft((s) => ({ ...s, minimumPayment: e.target.value }))} />
        <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Cycle anchor date<input className="dl-input mt-1 h-10 w-full text-[12px]" type="date" value={cardDraft.cycleStartDate} onChange={(e) => setCardDraft((s) => ({ ...s, cycleStartDate: e.target.value }))} /></label>
        <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Cycle days<input className="dl-input mt-1 h-10 w-full text-[12px]" type="number" min="1" value={cardDraft.cycleDays} onChange={(e) => setCardDraft((s) => ({ ...s, cycleDays: e.target.value }))} /></label>
        <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Grace days<input className="dl-input mt-1 h-10 w-full text-[12px]" type="number" min="0" value={cardDraft.graceDays} onChange={(e) => setCardDraft((s) => ({ ...s, graceDays: e.target.value }))} /></label>
        <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">APR %<input className="dl-input mt-1 h-10 w-full text-[12px]" type="number" min="0" step="0.01" placeholder="Optional" value={cardDraft.interestRate} onChange={(e) => setCardDraft((s) => ({ ...s, interestRate: e.target.value }))} /></label>
        <div className="flex justify-end gap-2 pt-1 sm:col-span-2"><button type="button" className="dl-btn dl-btn-ghost h-10 px-4" onClick={() => setShowCardForm(false)}>Cancel</button><button className="dl-btn dl-btn-primary h-10 px-4" disabled={!cardDraft.name.trim() || Number(cardDraft.balance) < 0 || Number(cardDraft.limit) <= 0}><Plus className="h-3.5 w-3.5" /> Add credit card</button></div>
      </form></AccountModal>}
      {showLoanForm && <AccountModal title="Add loan" onClose={() => setShowLoanForm(false)}><form onSubmit={addLoan} className="grid gap-3 sm:grid-cols-2">
        <input className="dl-input h-10 min-w-0" placeholder="Loan name" aria-label="Loan name" value={loanDraft.name} onChange={(e) => setLoanDraft((s) => ({ ...s, name: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" placeholder="Bank / lender" aria-label="Loan lender" value={loanDraft.lender} onChange={(e) => setLoanDraft((s) => ({ ...s, lender: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Outstanding balance" aria-label="Loan balance" value={loanDraft.balance} onChange={(e) => setLoanDraft((s) => ({ ...s, balance: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Monthly payment" aria-label="Loan monthly payment" value={loanDraft.monthlyPayment} onChange={(e) => setLoanDraft((s) => ({ ...s, monthlyPayment: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" type="number" min="1" max="31" placeholder="Due day (optional)" aria-label="Loan due day of month" value={loanDraft.dueDay} onChange={(e) => setLoanDraft((s) => ({ ...s, dueDay: e.target.value }))} />
        <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Interest rate % (optional)" aria-label="Loan interest rate" value={loanDraft.interestRate} onChange={(e) => setLoanDraft((s) => ({ ...s, interestRate: e.target.value }))} />
        <div className="flex justify-end gap-2 pt-1 sm:col-span-2"><button type="button" className="dl-btn dl-btn-ghost h-10 px-4" onClick={() => setShowLoanForm(false)}>Cancel</button><button className="dl-btn dl-btn-primary h-10 px-4" disabled={!loanDraft.name.trim() || Number(loanDraft.balance) < 0}><Plus className="h-3.5 w-3.5" /> Add loan</button></div>
      </form></AccountModal>}

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3 px-1"><div><p className="dl-eyebrow">Savings goals</p><h2 className="dl-display mt-1 text-[28px]">A jar for each dream.</h2></div><a href="#plans" className="flex items-center gap-1 text-[12px] font-semibold text-[var(--dl-primary)]">View plans <ArrowUpRight className="h-3.5 w-3.5" /></a></div>
        {state.jars.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{state.jars.map((jar) => { const pct = jar.goal > 0 ? Math.min(100, jar.saved / jar.goal * 100) : 0; return <div key={jar.id} className="dl-card flex min-w-0 flex-col p-5"><div className="flex items-start justify-between gap-2"><div className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: TONE[jar.tone].soft, color: TONE[jar.tone].ink }}><Wallet className="h-5 w-5" /></span><div className="min-w-0"><h3 className="dl-display truncate text-[21px]">{jar.name}</h3><p className="text-[11.5px] text-[var(--dl-ink-3)]">{jar.monthly ? `${money(jar.monthly)} / month` : "Savings goal"}</p></div></div><span className="text-[14px] font-bold" style={{ color: TONE[jar.tone].ink }}>{Math.round(pct)}%</span></div><div className="relative mt-4 flex h-[145px] items-end justify-center overflow-hidden rounded-[20px]" style={{ background: TONE[jar.tone].soft }}><SavingsJar pct={pct} tone={jar.tone} saved={jar.saved} goal={jar.goal} /></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--dl-track)]"><div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: TONE[jar.tone].ink }} /></div><div className="mt-2 flex justify-between text-[12px]"><span><strong>{money(jar.saved)}</strong> of {money(jar.goal)}</span><button onClick={() => moneyStore.update((s) => ({ ...s, jars: s.jars.filter((x) => x.id !== jar.id) }))} aria-label={`Delete ${jar.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button></div><div className="mt-3 grid grid-cols-3 gap-1.5"><button className="dl-btn dl-btn-ghost h-8 px-1 text-[11px]" onClick={() => contribute(jar, 25)}>+{money(25)}</button><button className="dl-btn dl-btn-ghost h-8 px-1 text-[11px]" onClick={() => contribute(jar, 100)}>+{money(100)}</button><button className="dl-btn dl-btn-primary h-8 px-1 text-[11px]" disabled={!jar.monthly} onClick={() => contribute(jar, jar.monthly)}><Plus className="h-3 w-3" /> {money(jar.monthly)}</button></div><div className="mt-2 flex gap-1.5"><input className="dl-input h-8 min-w-0 flex-1" type="number" min="0.01" step="0.01" placeholder="Other amount" value={contribution[jar.id] ?? ""} onChange={(e) => setContribution((s) => ({ ...s, [jar.id]: e.target.value }))} aria-label={`Contribution to ${jar.name}`} /><button className="dl-btn dl-btn-ghost h-8 px-3" disabled={Number(contribution[jar.id]) <= 0} onClick={() => contribute(jar, Number(contribution[jar.id]))}>Add</button></div></div>; })}</div> : <div className="dl-card p-5"><Empty>No savings goals yet. Add a jar below to start tracking a goal.</Empty></div>}
        <form onSubmit={addJar} className="dl-card mt-4 grid gap-2 p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(100px,0.8fr)_minmax(100px,0.8fr)_auto]"><input className="dl-input h-9 min-w-0" placeholder="Savings goal" value={jarName} onChange={(e) => setJarName(e.target.value)} aria-label="Savings goal name" /><input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Target amount" value={jarGoal} onChange={(e) => setJarGoal(e.target.value)} aria-label="Savings goal target" /><input className="dl-input h-9 min-w-0" type="number" min="0" step="0.01" placeholder="Monthly contribution (optional)" value={jarMonthly} onChange={(e) => setJarMonthly(e.target.value)} aria-label="Monthly contribution" /><button className="dl-btn dl-btn-primary h-9" disabled={!jarName.trim() || Number(jarGoal) <= 0}><Plus className="h-3.5 w-3.5" /> Add jar</button></form>
      </section>

      <section className="dl-card p-5 sm:p-6">
        <CardHeading tone="sky" icon={<CircleDollarSign className="h-5 w-5" />} title="Six months of spending" subtitle={history.length ? `Averaging ${money(history.reduce((sum, x) => sum + x.spent, 0) / history.length)} a month` : "Spending history will build as you log receipts"} />
        {history.length ? <div className="relative mt-5 h-[230px] overflow-hidden"><div className="absolute inset-0 flex flex-col justify-between">{[0, 1, 2, 3].map((i) => <div key={i} className="border-t border-[var(--dl-line)]" />)}</div><svg viewBox="0 0 600 200" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><defs><linearGradient id="moneyLine" x1="0" x2="1"><stop stopColor="#3654ed" /><stop offset="1" stopColor="#a24cf4" /></linearGradient></defs>{state.monthBudget > 0 && <line x1="0" x2="600" y1={200 - state.monthBudget / historyMax * 180} y2={200 - state.monthBudget / historyMax * 180} stroke="#e5486a" strokeWidth="2" strokeDasharray="7 6" />}{history.length > 1 && <polyline points={history.map((m, i) => `${history.length === 1 ? 300 : i * 600 / (history.length - 1)},${200 - m.spent / historyMax * 180}`).join(" ")} fill="none" stroke="url(#moneyLine)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}{history.map((m, i) => <circle key={i} cx={history.length === 1 ? 300 : i * 600 / (history.length - 1)} cy={200 - m.spent / historyMax * 180} r="5" fill="white" stroke="#6d57ee" strokeWidth="3" />)}</svg><div className="absolute inset-x-0 bottom-0 flex justify-between">{history.map((m, i) => <span key={`${m.m}-${i}`} className="text-[10px] text-[var(--dl-ink-3)]">{m.m}</span>)}</div></div> : <Empty>No monthly history yet. Once you log spending, this chart will show how each month compares.</Empty>}
        <div className="mt-4 grid max-w-xl grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-3" style={{ borderColor: "var(--dl-line)" }}><label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Monthly budget<input className="dl-input mt-1 h-9 w-full text-[13px]" type="number" min="0" step="1" value={state.monthBudget || ""} placeholder="Set monthly budget" onChange={(e) => moneyStore.update((s) => ({ ...s, monthBudget: Math.max(0, Number(e.target.value) || 0) }))} /></label><div className="hidden items-end text-[11px] text-[var(--dl-ink-3)] sm:flex">{state.monthBudget ? `Budget ${money(state.monthBudget)}` : "Set a monthly budget to compare"}</div></div>
      </section>
    </div>
  );
}

function addDateDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00`);
  date.setDate(date.getDate() + days);
  return moneyDateKey(date);
}
function activeCycleStart(anchor: string, cycleDays: number, today: string) {
  const length = Math.max(1, cycleDays);
  const elapsed = Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${anchor}T12:00:00`).getTime()) / 86400000);
  return elapsed < 0 ? anchor : addDateDays(anchor, Math.floor(elapsed / length) * length);
}
function CreditCardRow({ card, onUpdate, onTransaction, onDelete }: { card: CreditCard; onUpdate: (card: CreditCard) => void; onTransaction: (transaction: CreditTransaction) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(card);
  const [type, setType] = useState<CreditTransaction["type"]>("purchase");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(moneyDateKey());
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<Cat>("shopping");
  const cycleDays = card.cycleDays ?? 30;
  const graceDays = card.graceDays ?? 15;
  const cycleStart = activeCycleStart(card.cycleStartDate ?? moneyDateKey(), cycleDays, moneyDateKey());
  const cycleEnd = addDateDays(cycleStart, cycleDays - 1);
  const paymentDue = addDateDays(cycleEnd, graceDays);
  const allTransactions = card.transactions ?? [];
  const cyclePurchases = allTransactions.filter((transaction) => transaction.type === "purchase" && transaction.date >= cycleStart && transaction.date <= cycleEnd).reduce((sum, transaction) => sum + transaction.amount, 0);
  const cycleCharges = allTransactions.filter((transaction) => (transaction.type === "interest" || transaction.type === "fee") && transaction.date >= cycleStart && transaction.date <= cycleEnd).reduce((sum, transaction) => sum + transaction.amount, 0);
  const cyclePayments = allTransactions.filter((transaction) => transaction.type === "payment" && transaction.date >= cycleStart && transaction.date <= paymentDue).reduce((sum, transaction) => sum + transaction.amount, 0);
  const utilization = card.limit > 0 ? Math.min(100, card.balance / card.limit * 100) : 0;
  function submitTransaction(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || !date || (type === "payment" && value > card.balance)) return;
    onTransaction({ id: uid(), type, amount: value, date, note: note.trim() || type[0].toUpperCase() + type.slice(1), category: type === "purchase" ? category : undefined });
    setAmount(""); setNote("");
  }
  return <article className="py-4">
    {editing ? <div className="grid gap-2 sm:grid-cols-2">
      <input className="dl-input h-8 min-w-0" aria-label="Edit card name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      <input className="dl-input h-8 min-w-0" aria-label="Edit issuer" value={draft.issuer} onChange={(e) => setDraft({ ...draft, issuer: e.target.value })} placeholder="Bank / issuer" />
      <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Edit card balance" value={draft.balance} onChange={(e) => setDraft({ ...draft, balance: Number(e.target.value) })} />
      <input className="dl-input h-8 min-w-0" type="number" min="0.01" step="0.01" aria-label="Edit credit limit" value={draft.limit} onChange={(e) => setDraft({ ...draft, limit: Number(e.target.value) })} />
      <input className="dl-input h-8 min-w-0" type="date" aria-label="Cycle start date" value={draft.cycleStartDate ?? ""} onChange={(e) => setDraft({ ...draft, cycleStartDate: e.target.value })} />
      <input className="dl-input h-8 min-w-0" type="number" min="1" aria-label="Billing cycle days" value={draft.cycleDays ?? 30} onChange={(e) => setDraft({ ...draft, cycleDays: Number(e.target.value) })} />
      <input className="dl-input h-8 min-w-0" type="number" min="0" aria-label="Grace period days" value={draft.graceDays ?? 15} onChange={(e) => setDraft({ ...draft, graceDays: Number(e.target.value) })} />
      <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Card APR percent" value={draft.interestRate ?? 0} onChange={(e) => setDraft({ ...draft, interestRate: Number(e.target.value) })} placeholder="APR %" />
      <input className="dl-input h-8 min-w-0" type="number" min="1" max="31" aria-label="Card due day of month" value={draft.dueDay ?? ""} onChange={(e) => setDraft({ ...draft, dueDay: e.target.value ? Number(e.target.value) : null })} placeholder="Due day" />
      <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Minimum card payment" value={draft.minimumPayment} onChange={(e) => setDraft({ ...draft, minimumPayment: Number(e.target.value) })} placeholder="Minimum payment" />
      <div className="flex gap-2 sm:col-span-2"><button className="dl-btn dl-btn-primary h-8 px-3" disabled={!draft.name.trim() || draft.limit <= 0} onClick={() => { onUpdate(draft); setEditing(false); }}>Save card</button><button className="dl-btn dl-btn-ghost h-8 px-3" onClick={() => { setDraft(card); setEditing(false); }}>Cancel</button></div>
    </div> : <>
      <div className="flex items-start gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: TONE.blue.soft, color: TONE.blue.ink }}><CreditCardIcon className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{card.name}</span><span className="block text-[11px] text-[var(--dl-ink-3)]">{card.issuer || "Credit card"} · {money(card.balance)} owed of {money(card.limit)}</span></span><button className="text-[11px] font-semibold text-[var(--dl-primary)]" onClick={() => { setDraft(card); setEditing(true); }}>Edit</button><button onClick={onDelete} aria-label={`Delete ${card.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--dl-track)]"><div className="h-full rounded-full bg-[var(--dl-primary)]" style={{ width: `${utilization}%` }} /></div>
      <p className="mt-2 text-[11px] text-[var(--dl-ink-2)]">Cycle: {cycleStart}–{cycleEnd} · {graceDays}-day grace period · payment due {paymentDue}{card.interestRate ? ` · APR ${card.interestRate}%` : ""}</p>
      <div className="mt-2 grid grid-cols-3 gap-1.5"><SmallMetric label="Purchases" value={money(cyclePurchases)} note="this cycle" tone="sky" /><SmallMetric label="Interest & fees" value={money(cycleCharges)} note="this cycle" tone="coral" /><SmallMetric label="Payments" value={money(cyclePayments)} note="this cycle" tone="green" /></div>
      <form onSubmit={submitTransaction} className="mt-3 grid gap-2 sm:grid-cols-[minmax(110px,.7fr)_minmax(90px,.6fr)_minmax(130px,.8fr)_minmax(120px,1fr)_auto]">
        <select className="dl-input dl-select h-9" aria-label="Credit card activity type" value={type} onChange={(e) => setType(e.target.value as CreditTransaction["type"])}><option value="purchase">Purchase</option><option value="payment">Payment</option><option value="interest">Statement interest</option><option value="fee">Fee</option></select>
        <input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Amount" aria-label="Credit card activity amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className="dl-input h-9 min-w-0" type="date" aria-label="Credit card activity date" value={date} onChange={(e) => setDate(e.target.value)} />
        {type === "purchase" ? <select className="dl-input dl-select h-9" aria-label="Purchase category" value={category} onChange={(e) => setCategory(e.target.value as Cat)}>{CAT_ORDER.map((cat) => <option value={cat} key={cat}>{CATS[cat].label}</option>)}</select> : <input className="dl-input h-9 min-w-0" placeholder="Note (optional)" aria-label="Credit card activity note" value={note} onChange={(e) => setNote(e.target.value)} />}
        <button className="dl-btn dl-btn-ghost h-9" disabled={Number(amount) <= 0 || (type === "payment" && Number(amount) > card.balance)}><Plus className="h-3.5 w-3.5" /> Log</button>
      </form>
      <p className="mt-1 text-[10px] text-[var(--dl-ink-3)]">Purchases and statement charges count toward monthly spend. Payments lower the card balance. Log interest when it appears on your statement; no interest is estimated automatically.</p>
      {(card.transactions?.length ?? 0) > 0 && <div className="mt-2 rounded-xl bg-[var(--dl-surface-2)] px-3 py-1">{[...(card.transactions ?? [])].slice(-3).reverse().map((transaction) => <div key={transaction.id} className="flex justify-between gap-2 border-b py-1.5 text-[10.5px] last:border-0" style={{ borderColor: "var(--dl-line)" }}><span className="truncate">{transaction.date} · {transaction.note}</span><strong>{transaction.type === "payment" ? "−" : "+"}{money(transaction.amount)}</strong></div>)}</div>}
    </>}
  </article>;
}
function LoanRow({ loan, onUpdate, onPayment, onDelete }: { loan: Loan; onUpdate: (loan: Loan) => void; onPayment: (installment: LoanInstallment) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(loan);
  const [dueDate, setDueDate] = useState(moneyDateKey());
  const [amount, setAmount] = useState(loan.monthlyPayment ? String(loan.monthlyPayment) : "");
  const [principal, setPrincipal] = useState(loan.monthlyPayment ? String(loan.monthlyPayment) : "");
  const [installmentCount, setInstallmentCount] = useState("1");
  const schedule = loan.schedule ?? [];
  function addInstallment(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount), principalValue = Number(principal), count = Math.max(1, Math.min(360, Number(installmentCount) || 1));
    if (!dueDate || !Number.isFinite(value) || value <= 0 || !Number.isFinite(principalValue) || principalValue < 0 || principalValue > value) return;
    const start = new Date(`${dueDate}T12:00:00`);
    const added = Array.from({ length: count }, (_, index) => {
      const year = start.getFullYear(), month = start.getMonth() + index;
      const day = Math.min(start.getDate(), new Date(year, month + 1, 0).getDate());
      const scheduledDate = moneyDateKey(new Date(year, month, day));
      return { id: uid(), dueDate: scheduledDate, amount: value, principal: principalValue, paid: false };
    });
    onUpdate({ ...loan, schedule: [...schedule, ...added].sort((a, b) => a.dueDate.localeCompare(b.dueDate)) });
    setAmount(loan.monthlyPayment ? String(loan.monthlyPayment) : ""); setPrincipal(loan.monthlyPayment ? String(loan.monthlyPayment) : "");
  }
  function markPaid(item: LoanInstallment) {
    if (item.paid) return;
    const paidDate = moneyDateKey();
    onUpdate({ ...loan, balance: Math.max(0, loan.balance - item.principal), schedule: schedule.map((x) => x.id === item.id ? { ...x, paid: true, paidDate } : x) });
    onPayment(item);
  }
  return <article className="py-4">
    <div className="flex items-start gap-2"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: TONE.violet.soft, color: TONE.violet.ink }}><Landmark className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{loan.name}</span><span className="block text-[11px] text-[var(--dl-ink-3)]">{loan.lender || "Loan"} · {money(loan.balance)} outstanding · {money(loan.monthlyPayment)} planned{loan.interestRate ? ` · ${loan.interestRate}% APR` : ""}</span></span><button className="text-[11px] font-semibold text-[var(--dl-primary)]" onClick={() => { setDraft(loan); setEditing(!editing); }}>{editing ? "Close" : "Edit"}</button><button onClick={onDelete} aria-label={`Delete ${loan.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button></div>
    {editing && <div className="mt-3 grid gap-2 sm:grid-cols-2"><input className="dl-input h-8 min-w-0" aria-label="Edit loan name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /><input className="dl-input h-8 min-w-0" aria-label="Edit lender" value={draft.lender} onChange={(e) => setDraft({ ...draft, lender: e.target.value })} placeholder="Bank / lender" /><input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Edit loan balance" value={draft.balance} onChange={(e) => setDraft({ ...draft, balance: Number(e.target.value) })} /><input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Edit monthly payment" value={draft.monthlyPayment} onChange={(e) => setDraft({ ...draft, monthlyPayment: Number(e.target.value) })} /><input className="dl-input h-8 min-w-0" type="number" min="1" max="31" aria-label="Edit loan due day" value={draft.dueDay ?? ""} onChange={(e) => setDraft({ ...draft, dueDay: e.target.value ? Number(e.target.value) : null })} placeholder="Due day" /><input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Edit loan interest rate" value={draft.interestRate} onChange={(e) => setDraft({ ...draft, interestRate: Number(e.target.value) })} /><button className="dl-btn dl-btn-primary h-8 px-3 sm:col-span-2" disabled={!draft.name.trim()} onClick={() => { onUpdate(draft); setEditing(false); }}>Save loan</button></div>}
    <form onSubmit={addInstallment} className="mt-3 grid gap-2 sm:grid-cols-[minmax(130px,1fr)_minmax(90px,.8fr)_minmax(100px,.8fr)_90px_auto]"><input className="dl-input h-9 min-w-0" type="date" aria-label="First installment due date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /><input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Payment" aria-label="Installment amount" value={amount} onChange={(e) => setAmount(e.target.value)} /><input className="dl-input h-9 min-w-0" type="number" min="0" step="0.01" placeholder="Principal" aria-label="Installment principal portion" value={principal} onChange={(e) => setPrincipal(e.target.value)} /><input className="dl-input h-9 min-w-0" type="number" min="1" max="360" aria-label="Number of monthly installments" value={installmentCount} onChange={(e) => setInstallmentCount(e.target.value)} /><button className="dl-btn dl-btn-ghost h-9" disabled={Number(amount) <= 0 || Number(principal) < 0 || Number(principal) > Number(amount)}><Plus className="h-3.5 w-3.5" /> Schedule</button></form>
    {schedule.length > 0 ? <div className="mt-2 rounded-xl bg-[var(--dl-surface-2)] px-3 py-1">{schedule.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-2 border-b py-2 last:border-0" style={{ borderColor: "var(--dl-line)" }}><span className="min-w-0 flex-1 text-[11px]"><strong>{item.dueDate}</strong> · {money(item.amount)}{item.principal !== item.amount ? ` (${money(item.principal)} principal)` : ""}{item.paid ? ` · paid ${item.paidDate ?? ""}` : " · due"}</span>{!item.paid && <button className="dl-btn dl-btn-ghost h-7 px-2.5 text-[10px]" onClick={() => markPaid(item)}>Mark paid</button>}</div>)}</div> : <p className="mt-2 text-[10.5px] text-[var(--dl-ink-3)]">Add each installment with its due date. Marking it paid reduces principal and adds the full payment to monthly spend.</p>}
  </article>;
}

function DonutSegments({ categories, values, total }: { categories: Cat[]; values: Record<Cat, number>; total: number }) {
  const circumference = 2 * Math.PI * 78;
  const segments = categories.reduce<{ cat: Cat; length: number; offset: number }[]>((out, cat) => {
    const length = total > 0 ? values[cat] / total * circumference : 0;
    const previous = out[out.length - 1];
    out.push({ cat, length, offset: previous ? previous.offset + previous.length : 0 });
    return out;
  }, []);
  return <>{segments.map(({ cat, length, offset }) => <circle key={cat} cx="110" cy="110" r="78" fill="none" stroke={CATS[cat].color} strokeWidth="25" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset} />)}</>;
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
function AccountModal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className="dl-card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5 shadow-2xl sm:p-7">
      <div className="mb-5 flex items-center justify-between gap-3"><div><p className="dl-eyebrow">Account setup</p><h2 className="dl-display mt-1 text-[28px]">{title}</h2></div><button type="button" className="dl-btn dl-btn-ghost h-9 px-3" onClick={onClose}>Close</button></div>
      {children}
    </section>
  </div>;
}
