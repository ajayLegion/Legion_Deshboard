"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  CircleDollarSign,
  CreditCard as CreditCardIcon,
  Landmark,
  Plus,
  Receipt,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  CADENCE_LABELS,
  CATS,
  CURRENCY,
  buildForecastForRange,
  clampedMonthDate,
  computeForecastSummary,
  dateAt,
  getCardCycleInfo,
  markLoanInstallmentPaid,
  monthByCat,
  monthKey,
  money,
  moneyDateKey,
  moneyStore,
  parseDateKey,
  recordQuickCardPayment,
  recordQuickLoanPayment,
  recordSpend,
  removeSpend,
  toNoon,
  toggleBillPaid,
  type Bill,
  type BillCadence,
  type Cat,
  type CreditCard,
  type CreditTransaction,
  type ForecastFilter,
  type ForecastHorizon,
  type ForecastItem,
  type Jar,
  type Loan,
  type LoanInstallment,
  type Spend,
} from "./data/money";
import { TONE, uid, type Tone } from "./store";

const CAT_ORDER: Cat[] = ["home", "food", "fun", "shopping", "transport", "health", "education"];
type SpendCategoryBreakdown = { key: string; name: string; amount: number; color: string };

function customCategoryTotals(spends: Spend[]): SpendCategoryBreakdown[] {
  const totals = new Map<string, SpendCategoryBreakdown>();
  for (const item of spends) {
    const name = item.customCategory?.trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    const existing = totals.get(key);
    if (existing) existing.amount += item.amount;
    else totals.set(key, { key: `custom:${key}`, name, amount: item.amount, color: CATS[item.cat].color });
  }
  return [...totals.values()];
}

const nowTime = (date: Date) =>
  `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

export default function MoneyPage({ now }: { now: Date }) {
  const state = moneyStore.use() ?? moneyStore.get();
  const today = toNoon(now);
  const todayKey = moneyDateKey(today);
  const currentMonthKey = monthKey(today);

  // Spend form
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [spendDate, setSpendDate] = useState(todayKey);
  const [category, setCategory] = useState<Cat>("food");
  const [customCategory, setCustomCategory] = useState("");
  const [showCustomCategory, setShowCustomCategory] = useState(false);

  // Upgraded bill/estimate form (supports cadence + category + date)
  const [billName, setBillName] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billDay, setBillDay] = useState("");
  const [billDate, setBillDate] = useState(todayKey);
  const [billKind, setBillKind] = useState<Bill["kind"]>("bill");
  const [billCadence, setBillCadence] = useState<BillCadence>("monthly");
  const [billCat, setBillCat] = useState<Cat>("home");

  // Jar / card / loan forms
  const [jarName, setJarName] = useState("");
  const [jarGoal, setJarGoal] = useState("");
  const [jarMonthly, setJarMonthly] = useState("");
  const [cardDraft, setCardDraft] = useState({
    name: "",
    issuer: "",
    balance: "",
    limit: "",
    dueDay: "",
    minimumPayment: "",
    cycleStartDate: todayKey,
    cycleDays: "30",
    graceDays: "15",
    interestRate: "42",
  });
  const [loanDraft, setLoanDraft] = useState({
    name: "",
    lender: "",
    balance: "",
    monthlyPayment: "",
    dueDay: "",
    interestRate: "",
  });
  const [showCardForm, setShowCardForm] = useState(false);
  const [showLoanForm, setShowLoanForm] = useState(false);
  const [contribution, setContribution] = useState<Record<string, string>>({});

  // Forecast controls
  const [horizon, setHorizon] = useState<ForecastHorizon>("30d");
  const [sourceFilter, setSourceFilter] = useState<ForecastFilter>("all");
  const [includeVariablePace, setIncludeVariablePace] = useState(false);
  const [autoLogPaidBills, setAutoLogPaidBills] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1, 12, 0, 0)
  );

  // Today & monthly spend
  const isSpendDateToday = spendDate === todayKey;
  const todaySpends = state.spends.filter((x) => x.date ? x.date === spendDate : isSpendDateToday);
  const spend = todaySpends.reduce((sum, item) => sum + item.amount, 0);
  const todayByCat = todaySpends.reduce<Record<Cat, number>>(
    (totals, item) => item.customCategory?.trim() ? totals : ({ ...totals, [item.cat]: totals[item.cat] + item.amount }),
    { food: 0, transport: 0, fun: 0, home: 0, health: 0, shopping: 0, education: 0 }
  );
  const todayCustomCategories = customCategoryTotals(todaySpends);
  const byCat = monthByCat(state, currentMonthKey);
  const monthSpends = state.spends.filter((item) => !item.date || item.date.slice(0, 7) === currentMonthKey);
  const monthCustomCategories = customCategoryTotals(monthSpends);
  const categories: SpendCategoryBreakdown[] = [
    ...CAT_ORDER.filter((cat) => byCat[cat] > 0).map((cat) => ({ key: cat, name: CATS[cat].label, amount: byCat[cat], color: CATS[cat].color })),
    ...monthCustomCategories,
  ];
  const todayCategories: SpendCategoryBreakdown[] = [
    ...CAT_ORDER.filter((cat) => todayByCat[cat] > 0).map((cat) => ({ key: cat, name: CATS[cat].label, amount: todayByCat[cat], color: CATS[cat].color })),
    ...todayCustomCategories,
  ];
  const monthlySpend = categories.reduce((sum, item) => sum + item.amount, 0);
  const largest = categories.reduce<SpendCategoryBreakdown | null>(
    (big, item) => (!big || item.amount > big.amount ? item : big),
    null
  );

  // Savings
  const goalsTotal = state.jars.reduce((n, jar) => n + jar.goal, 0);
  const savingsTotal = state.jars.reduce((n, jar) => n + Math.min(jar.saved, jar.goal), 0);
  const savingsPct = goalsTotal ? Math.round(Math.min(1, savingsTotal / goalsTotal) * 100) : 0;

  // Forecast summary from money.ts
  const forecast = useMemo(
    () => computeForecastSummary(state, now, horizon, sourceFilter),
    [state, now, todayKey, horizon, sourceFilter]
  );

  const totalForecastSpend =
    forecast.committedCashOutflow + (includeVariablePace ? forecast.projectedVariableSpend : 0);

  const budgetLeft = state.monthBudget ? state.monthBudget - monthlySpend : null;
  const safeToSpend = state.monthBudget
    ? state.monthBudget - monthlySpend - forecast.committedBudgetRestOfMonth
    : null;

  // Header next-due pill (always unfiltered across all sources)
  const nextUnpaidItem = useMemo(() => {
    const all30 = computeForecastSummary(state, now, "30d", "all");
    return all30.unpaidItems[0] ?? null;
  }, [state, now, todayKey]);

  // Calendar grid across all sources
  const calendarStart = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1 - ((calendarMonth.getDay() + 6) % 7),
    12,
    0,
    0
  );
  const calendarDays = Array.from({ length: 42 }, (_, i) => dateAt(calendarStart, i));
  const calendarEnd = calendarDays[calendarDays.length - 1];

  const calendarItemsByDate = useMemo(() => {
    const allInGrid = buildForecastForRange(state, now, calendarStart, calendarEnd, false);
    const map = new Map<string, ForecastItem[]>();
    for (const item of allInGrid) {
      const bucket = map.get(item.dateKey) ?? [];
      bucket.push(item);
      map.set(item.dateKey, bucket);
    }
    return map;
  }, [state, now, moneyDateKey(calendarStart), moneyDateKey(calendarEnd)]);

  const matchesSourceFilter = (item: ForecastItem) => {
    if (sourceFilter === "all") return true;
    if (sourceFilter === "bills") return item.source === "bill" || item.source === "sub";
    return item.source === "loan" || item.source === "card";
  };

  const visibleEstimates = selectedDate
    ? (calendarItemsByDate.get(selectedDate) ?? []).filter(matchesSourceFilter)
    : forecast.items;

  const selectedDateUnpaidTotal = selectedDate
    ? visibleEstimates.filter((x) => !x.paid).reduce((sum, x) => sum + x.amount, 0)
    : forecast.committedCashOutflow;

  const totalDebt =
    state.creditCards.reduce((sum, card) => sum + card.balance, 0) +
    state.loans.reduce((sum, loan) => sum + loan.balance, 0);
  const monthlyDebtPayments =
    state.creditCards.reduce((sum, card) => sum + card.minimumPayment, 0) +
    state.loans.reduce((sum, loan) => sum + loan.monthlyPayment, 0);

  const history = state.months.slice(-6);
  const historyMax = Math.max(state.monthBudget, ...history.map((x) => x.spent), 1);
  const monthName = now.toLocaleDateString(undefined, { month: "long" });
  const horizonLabel =
    horizon === "7d"
      ? "Next 7 days"
      : horizon === "14d"
        ? "Next 14 days"
        : horizon === "30d"
          ? "Next 30 days"
          : `Rest of ${monthName}`;

  const isViewingCurrentCalendarMonth =
    calendarMonth.getFullYear() === today.getFullYear() &&
    calendarMonth.getMonth() === today.getMonth();

  const billFormValid =
    Boolean(billName.trim()) &&
    Number(billAmount) > 0 &&
    (billCadence === "monthly"
      ? Number.isInteger(Number(billDay)) && Number(billDay) >= 1 && Number(billDay) <= 31
      : Boolean(billDate));

  function logSpend(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (!label.trim() || !Number.isFinite(value) || value <= 0 || (showCustomCategory && !customCategory.trim())) return;
    recordSpend({
      id: uid(),
      label: label.trim(),
      amount: value,
      cat: category,
      ...(customCategory.trim() ? { customCategory: customCategory.trim() } : {}),
      at: nowTime(now),
      date: spendDate,
    });
    setLabel("");
    setAmount("");
    setCustomCategory("");
  }

  function addBill(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(billAmount);
    if (!billName.trim() || !Number.isFinite(value) || value <= 0) return;

    let dueDay: number;
    let startDate: string;
    if (billCadence === "monthly") {
      dueDay = Number(billDay);
      if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return;
      startDate = todayKey;
    } else {
      if (!billDate) return;
      dueDay = parseDateKey(billDate).getDate();
      startDate = billDate;
    }

    const tone: Tone = billKind === "sub" ? "violet" : CATS[billCat].tone;
    moneyStore.update((s) => ({
      ...s,
      bills: [
        ...s.bills,
        {
          id: uid(),
          name: billName.trim(),
          amount: value,
          day: dueDay,
          tone,
          kind: billKind,
          cadence: billCadence,
          startDate,
          cat: billCat,
          paidMonth: null,
          paidKeys: [],
        },
      ],
    }));
    setBillName("");
    setBillAmount("");
    setBillDay("");
  }

  function addJar(e: React.FormEvent) {
    e.preventDefault();
    const goal = Number(jarGoal);
    if (!jarName.trim() || !Number.isFinite(goal) || goal <= 0) return;
    const tones: Tone[] = ["sky", "violet", "green", "coral", "blue", "sun"];
    moneyStore.update((s) => ({
      ...s,
      jars: [
        ...s.jars,
        {
          id: uid(),
          name: jarName.trim(),
          goal,
          saved: 0,
          monthly: Math.max(0, Number(jarMonthly) || 0),
          tone: tones[s.jars.length % tones.length],
          emoji: "✦",
        },
      ],
    }));
    setJarName("");
    setJarGoal("");
    setJarMonthly("");
  }

  function addCreditCard(e: React.FormEvent) {
    e.preventDefault();
    const balance = Number(cardDraft.balance);
    const limit = Number(cardDraft.limit);
    const dueDay = cardDraft.dueDay ? Number(cardDraft.dueDay) : null;
    const minimumPayment = Number(cardDraft.minimumPayment) || balance * 0.05;
    if (
      !cardDraft.name.trim() ||
      !Number.isFinite(balance) ||
      balance < 0 ||
      !Number.isFinite(limit) ||
      limit <= 0
    ) {
      return;
    }
    if (dueDay !== null && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)) return;
    const card: CreditCard = {
      id: uid(),
      name: cardDraft.name.trim(),
      issuer: cardDraft.issuer.trim(),
      balance,
      limit,
      dueDay,
      minimumPayment,
      cycleStartDate: cardDraft.cycleStartDate || todayKey,
      cycleDays: Math.max(1, Number(cardDraft.cycleDays) || 30),
      graceDays: Math.max(0, Number(cardDraft.graceDays) || 0),
      interestRate: Math.max(0, Number(cardDraft.interestRate) || 42),
      transactions: [],
    };
    moneyStore.update((current) => ({ ...current, creditCards: [...current.creditCards, card] }));
    setCardDraft({
      name: "",
      issuer: "",
      balance: "",
      limit: "",
      dueDay: "",
      minimumPayment: "",
      cycleStartDate: todayKey,
      cycleDays: "30",
      graceDays: "15",
      interestRate: "42",
    });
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
    const loan: Loan = {
      id: uid(),
      name: loanDraft.name.trim(),
      lender: loanDraft.lender.trim(),
      balance,
      monthlyPayment,
      dueDay,
      interestRate,
      schedule: [],
    };
    moneyStore.update((current) => ({ ...current, loans: [...current.loans, loan] }));
    setLoanDraft({ name: "", lender: "", balance: "", monthlyPayment: "", dueDay: "", interestRate: "" });
    setShowLoanForm(false);
  }

  function contribute(jar: Jar, value: number) {
    if (!Number.isFinite(value) || value <= 0) return;
    moneyStore.update((s) => ({
      ...s,
      jars: s.jars.map((x) => (x.id === jar.id ? { ...x, saved: x.saved + value } : x)),
    }));
    setContribution((s) => ({ ...s, [jar.id]: "" }));
  }

  function formatDuePhrase(item: ForecastItem) {
    if (item.paid) return "Paid";
    if (item.days === 0) return "Due today";
    if (item.days > 0) return `Due in ${item.days} ${item.days === 1 ? "day" : "days"}`;
    const overdueDays = Math.abs(item.days);
    return `Overdue by ${overdueDays} ${overdueDays === 1 ? "day" : "days"}`;
  }

  return (
    <div className="space-y-5 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-5 px-1 pt-2 sm:pt-4">
        <div className="min-w-0">
          <p className="dl-eyebrow">Money</p>
          <h1 className="dl-display mt-1 text-[40px] leading-[1.02] sm:text-[52px]">
            Every coin, calmly counted.
          </h1>
          <p className="mt-3 max-w-162.5 text-[14.5px] leading-relaxed text-[var(--dl-ink-2)]">
            Monthly spending, card cycles, loan repayments, bills and savings goals in one view.
          </p>
        </div>
        <div
          className="flex items-center gap-3 rounded-[24px] border bg-white px-4 py-3 shadow-sm"
          style={{ borderColor: "var(--dl-line)" }}
        >
          <span
            className="flex h-11 w-11 items-center justify-center rounded-2xl"
            style={{
              background: nextUnpaidItem && nextUnpaidItem.days < 0 ? TONE.coral.soft : TONE.green.soft,
              color: nextUnpaidItem && nextUnpaidItem.days < 0 ? TONE.coral.ink : TONE.green.ink,
            }}
          >
            {nextUnpaidItem && nextUnpaidItem.days < 0 ? (
              <AlertCircle className="h-5 w-5" />
            ) : (
              <Wallet className="h-5 w-5" />
            )}
          </span>
          <div>
            <p className="text-[14px]">
              <strong>{savingsPct}%</strong> of all goals saved
            </p>
            <p className="text-[12px] text-[var(--dl-ink-3)]">
              {nextUnpaidItem
                ? nextUnpaidItem.days < 0
                  ? `Overdue: ${nextUnpaidItem.name} (${money(nextUnpaidItem.amount)})`
                  : nextUnpaidItem.days === 0
                    ? `Due today: ${nextUnpaidItem.name} (${money(nextUnpaidItem.amount)})`
                    : `Next due: ${nextUnpaidItem.name} in ${nextUnpaidItem.days}d`
                : "No unpaid commitments upcoming"}
            </p>
          </div>
        </div>
      </header>

      <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="dl-card flex min-w-0 flex-col p-5 sm:p-6">
          <CardHeading
            tone="violet"
            icon={<CircleDollarSign className="h-5 w-5" />}
            title={`Where ${monthName} went`}
            subtitle={`${money(monthlySpend)}${state.monthBudget ? ` of ${money(state.monthBudget)} budget` : " spent so far"
              } · category breakdown`}
          />
          <div className="grid flex-1 items-center gap-4 py-5 sm:grid-cols-[minmax(170px,0.9fr)_minmax(0,1.1fr)]">
            <div className="relative mx-auto aspect-square w-full max-w-[250px]">
              <svg viewBox="0 0 220 220" className="h-full w-full -rotate-90" aria-label="Monthly spending by category">
                <circle cx="110" cy="110" r="78" fill="none" stroke="var(--dl-track)" strokeWidth="25" />
                {categories.length > 0 && <DonutSegments categories={categories} total={monthlySpend} />}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-semibold text-[var(--dl-ink-3)]">This month</span>
                <span className="dl-display text-[31px] leading-tight">{money(monthlySpend)}</span>
                <span className="text-[11.5px] text-[var(--dl-ink-3)]">
                  {state.monthBudget ? `${money(state.monthBudget)} budget` : "No budget set"}
                </span>
              </div>
            </div>
            <div className="space-y-3">
              {categories.length ? (
                categories.map((item) => (
                  <div key={item.key} className="flex items-center gap-2.5 text-[13px]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
                    <span className="flex-1">{item.name}</span>
                    <span className="tabular-nums text-[var(--dl-ink-2)]">{money(item.amount)}</span>
                  </div>
                ))
              ) : (
                <Empty>No spending logged this month. Your category breakdown will appear here.</Empty>
              )}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 border-t pt-3" style={{ borderColor: "var(--dl-line)" }}>
            <SmallMetric
              label="Biggest"
              value={largest ? `${Math.round((largest.amount / monthlySpend) * 100)}%` : "—"}
              note={largest ? largest.name : "No spending yet"}
              tone="sun"
            />
            <SmallMetric
              label="Budget left"
              value={budgetLeft !== null ? money(Math.max(0, budgetLeft)) : "—"}
              note={budgetLeft !== null && budgetLeft < 0 ? `Over by ${money(Math.abs(budgetLeft))}` : "before upcoming"}
              tone={budgetLeft !== null && budgetLeft < 0 ? "coral" : "sky"}
            />
            <SmallMetric
              label="Safe to spend"
              value={safeToSpend !== null ? money(Math.max(0, safeToSpend)) : "—"}
              note={
                safeToSpend === null
                  ? "set budget below"
                  : safeToSpend < 0
                    ? `Short ${money(Math.abs(safeToSpend))} after due`
                    : `after ${money(forecast.committedBudgetRestOfMonth)} due`
              }
              tone={safeToSpend !== null && safeToSpend < 0 ? "coral" : "green"}
            />
          </div>
        </section>

        <section className="dl-card flex min-w-0 flex-col p-5 sm:p-6">
          <CardHeading
            tone="coral"
            icon={<Receipt className="h-5 w-5" />}
            title="Today's spend"
            subtitle={`${money(spend, 2)} logged ${isSpendDateToday ? "today" : `on ${new Date(`${spendDate}T12:00:00`).toLocaleDateString()}`} · included in the monthly total`}
          />
          <div className="my-3 rounded-[20px] p-4 sm:p-5" style={{ background: "var(--dl-soft-green)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-semibold" style={{ color: TONE.green.ink }}>
                {isSpendDateToday ? "Today's outflow" : "Outflow"}
              </p>
              <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">
                Date
                <input className="dl-input ml-2 h-8" type="date" aria-label="Choose spending date" value={spendDate} onChange={(e) => setSpendDate(e.target.value)} />
              </label>
            </div>
            <p className="dl-display mt-1 text-[42px] leading-none">{money(spend, 2)}</p>
            <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-white">
              {todayCategories.map((item) => (
                <span
                  key={item.key}
                  style={{ width: `${spend ? (item.amount / spend) * 100 : 0}%`, background: item.color }}
                />
              ))}
            </div>
          </div>
          <form onSubmit={logSpend} className="grid grid-cols-[90px_minmax(0,1fr)_auto] gap-2">
            <label className="sr-only" htmlFor="money-amount">Amount</label>
            <input
              id="money-amount"
              className="dl-input h-10 min-w-0"
              type="number"
              min="0.01"
              step="0.01"
              placeholder={`${CURRENCY}0.00`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <label className="sr-only" htmlFor="money-label">Purchase description</label>
            <input
              id="money-label"
              className="dl-input h-10 min-w-0"
              placeholder="What was it?"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <button className="dl-btn dl-btn-primary h-10 px-4" disabled={!label.trim() || Number(amount) <= 0 || (showCustomCategory && !customCategory.trim())}>
              Log
            </button>
            <div className="col-span-3 flex flex-wrap gap-1.5">
              {CAT_ORDER.map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setCategory(cat)}
                  aria-pressed={category === cat}
                  className="rounded-full border px-2.5 py-1 text-[11.5px] font-semibold"
                  style={{
                    borderColor: category === cat ? "transparent" : "var(--dl-line)",
                    color: category === cat ? "white" : "var(--dl-ink-2)",
                    background: category === cat ? CATS[cat].color : "var(--dl-surface-2)",
                  }}
                >
                  <span
                    className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
                    style={{ background: category === cat ? "white" : CATS[cat].color }}
                  />
                  {CATS[cat].label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowCustomCategory((shown) => !shown)}
                aria-pressed={showCustomCategory}
                className="rounded-full border px-2.5 py-1 text-[11.5px] font-semibold"
                style={{ borderColor: showCustomCategory ? "var(--dl-primary)" : "var(--dl-line)", color: showCustomCategory ? "var(--dl-primary)" : "var(--dl-ink-2)", background: "var(--dl-surface-2)" }}
              >
                + Custom category
              </button>
            </div>
            {showCustomCategory && (
              <label className="col-span-3 block">
                <span className="dl-eyebrow">Custom category name</span>
                <input
                  className="dl-input mt-1 h-9"
                  placeholder="e.g. Pet care, gifts, coffee"
                  value={customCategory}
                  onChange={(event) => setCustomCategory(event.target.value)}
                  aria-label="Custom category name for this spend"
                  maxLength={40}
                />
                <span className="mt-1 block text-[10px] text-[var(--dl-ink-3)]">The selected standard category still powers your charts.</span>
              </label>
            )}
          </form>
          <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--dl-line)" }}>
            <div className="mb-1 flex items-center justify-between">
              <p className="dl-eyebrow">Receipts</p>
              <span className="text-[11.5px] text-[var(--dl-ink-3)]">{todaySpends.length} {isSpendDateToday ? "today" : "receipts"}</span>
            </div>
            {todaySpends.length ? (
              <div className="max-h-44 divide-y overflow-y-auto" style={{ borderColor: "var(--dl-line)" }}>
                {[...todaySpends].reverse().map((item) => (
                  <div key={item.id} className="flex items-center gap-2.5 py-2">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold"
                      style={{ color: CATS[item.cat].color, background: `${CATS[item.cat].color}1d` }}
                    >
                      {(item.customCategory?.trim() || CATS[item.cat].label)[0].toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold">{item.label}</span>
                      <span className="block text-[11px] text-[var(--dl-ink-3)]">
                        {item.at} · {item.customCategory?.trim() || CATS[item.cat].label}
                      </span>
                    </span>
                    <span className="text-[12.5px] font-semibold">−{money(item.amount, 2)}</span>
                    <button
                      onClick={() => removeSpend(item.id, now)}
                      aria-label={`Delete ${item.label}`}
                      className="ml-1 text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>{isSpendDateToday ? "No receipts yet today. Log a spend above to start the list." : "No receipts for this date. Log a spend above to add one."}</Empty>
            )}
          </div>
        </section>
      </div>

      {/* UPGRADED UPCOMING SPEND ESTIMATE */}
      <section className="dl-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <CardHeading
            tone={forecast.overdueItems.length ? "coral" : "sun"}
            icon={<Bell className="h-5 w-5" />}
            title="Upcoming spend estimate"
            subtitle={`${money(totalForecastSpend)} projected (${horizonLabel.toLowerCase()}) · ${forecast.unpaidItems.length
              } unpaid${forecast.overdueItems.length ? ` · ${forecast.overdueItems.length} overdue` : ""}`}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["7d", "7d"],
                ["14d", "14d"],
                ["30d", "30d"],
                ["month", "Rest of month"],
              ] as [ForecastHorizon, string][]
            ).map(([value, text]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setHorizon(value);
                  setSelectedDate(null);
                }}
                aria-pressed={horizon === value && !selectedDate}
                className="rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors"
                style={{
                  borderColor: horizon === value && !selectedDate ? "transparent" : "var(--dl-line)",
                  background:
                    horizon === value && !selectedDate ? "var(--dl-primary)" : "var(--dl-surface-2)",
                  color: horizon === value && !selectedDate ? "white" : "var(--dl-ink-2)",
                }}
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        {/* Forecast Summary Strip */}
        <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
          <SmallMetric
            label={forecast.overdueTotal > 0 ? "Cash outflow (incl. overdue)" : "Committed cash outflow"}
            value={money(forecast.committedCashOutflow)}
            note={
              forecast.overdueTotal > 0
                ? `${money(forecast.overdueTotal)} overdue · ${forecast.unpaidItems.length} unpaid`
                : `${forecast.unpaidItems.length} unpaid ${forecast.unpaidItems.length === 1 ? "item" : "items"
                }`
            }
            tone={forecast.overdueTotal > 0 ? "coral" : "sun"}
          />
          <div
            className="flex flex-col justify-between rounded-2xl p-3"
            style={{ background: "var(--dl-surface-2)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--dl-ink-3)]">
                <TrendingUp className="h-3 w-3" style={{ color: TONE.sky.ink }} />
                Variable pace ({Math.max(1, forecast.horizonDays)}d)
              </p>
              <label className="flex cursor-pointer items-center gap-1.5 text-[10.5px] font-semibold text-[var(--dl-ink-2)]">
                <input
                  type="checkbox"
                  checked={includeVariablePace}
                  onChange={(e) => setIncludeVariablePace(e.target.checked)}
                  className="accent-[var(--dl-primary)]"
                />
                Include
              </label>
            </div>
            <p className="dl-display mt-1 text-[20px] leading-tight">
              {money(forecast.projectedVariableSpend)}
            </p>
            <p className="mt-0.5 truncate text-[10.5px] text-[var(--dl-ink-3)]">
              {forecast.dailyVariablePace > 0
                ? `~${money(forecast.dailyVariablePace)}/day (${forecast.variableWindowDays}d rolling avg)`
                : "Log everyday spends to estimate pace"}
            </p>
          </div>
          <SmallMetric
            label="Total forecast"
            value={money(totalForecastSpend)}
            note={
              safeToSpend !== null
                ? safeToSpend < 0
                  ? `Exceeds monthly budget by ${money(Math.abs(safeToSpend))}`
                  : `${money(safeToSpend)} budget buffer left this month`
                : includeVariablePace
                  ? "Committed cash + variable pace"
                  : "Committed bills, loans & cards"
            }
            tone={safeToSpend !== null && safeToSpend < 0 ? "coral" : "green"}
          />
        </div>

        {/* Filter bar + Auto-log option */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", "All items"],
                ["bills", "Bills & subs"],
                ["debt", "Loans & cards"],
              ] as [ForecastFilter, string][]
            ).map(([key, text]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSourceFilter(key)}
                aria-pressed={sourceFilter === key}
                className="rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  borderColor: sourceFilter === key ? "transparent" : "var(--dl-line)",
                  background: sourceFilter === key ? "var(--dl-ink)" : "transparent",
                  color: sourceFilter === key ? "white" : "var(--dl-ink-2)",
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-[var(--dl-ink-2)]">
            <input
              type="checkbox"
              checked={autoLogPaidBills}
              onChange={(e) => setAutoLogPaidBills(e.target.checked)}
              className="accent-[var(--dl-primary)]"
            />
            Sync paid bills into monthly spend
          </label>
        </div>

        <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_290px]">
          <div className="min-w-0 rounded-[20px] border p-4 sm:p-5" style={{ borderColor: "var(--dl-line)" }}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <p className="dl-eyebrow">
                  {selectedDate
                    ? parseDateKey(selectedDate).toLocaleDateString(undefined, {
                      weekday: "long",
                      month: "short",
                      day: "numeric",
                    })
                    : horizonLabel}
                </p>
                <p className="mt-1 text-[12px] text-[var(--dl-ink-3)]">
                  {selectedDate
                    ? `${visibleEstimates.length} scheduled · ${money(selectedDateUnpaidTotal)} unpaid`
                    : `${visibleEstimates.length} ${visibleEstimates.length === 1 ? "item" : "items"
                    } · click any calendar date to inspect`}
                </p>
              </div>
              {selectedDate && (
                <button
                  type="button"
                  className="dl-btn dl-btn-ghost h-8 px-3 text-[11px]"
                  onClick={() => setSelectedDate(null)}
                >
                  Show {horizonLabel.toLowerCase()}
                </button>
              )}
            </div>

            {visibleEstimates.length ? (
              <div className="divide-y" style={{ borderColor: "var(--dl-line)" }}>
                {visibleEstimates.map((item) => {
                  const badgeTone: Tone = item.status === "overdue" ? "coral" : item.tone;
                  return (
                    <div key={item.key} className="flex min-w-0 items-center gap-3 py-3 first:pt-2">
                      <span
                        className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl"
                        style={{ background: TONE[badgeTone].soft, color: TONE[badgeTone].ink }}
                      >
                        <span className="text-[15px] font-bold leading-none">{item.dueDate.getDate()}</span>
                        <span className="mt-0.5 text-[9px] font-semibold uppercase">
                          {item.dueDate.toLocaleDateString(undefined, { month: "short" })}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`truncate text-[13px] font-semibold ${item.paid ? "text-[var(--dl-ink-3)] line-through" : ""
                              }`}
                          >
                            {item.name}
                          </span>
                          {item.status === "overdue" && (
                            <span
                              className="shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold uppercase"
                              style={{ background: TONE.coral.soft, color: TONE.coral.ink }}
                            >
                              Overdue
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[11.5px] text-[var(--dl-ink-3)]">
                          {formatDuePhrase(item)} · {item.meta}
                          {item.bill?.cat ? ` · ${CATS[item.bill.cat].label}` : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-[13px] font-semibold tabular-nums">
                          {money(item.amount)}
                        </span>
                        <span className="text-[10px] text-[var(--dl-ink-3)]">
                          {item.source === "loan"
                            ? "loan"
                            : item.source === "card"
                              ? "card"
                              : "estimate"}
                        </span>
                      </span>

                      {item.bill && (
                        <>
                          <button
                            type="button"
                            className={`dl-btn h-8 shrink-0 px-2.5 text-[10.5px] ${item.paid ? "dl-btn-ghost" : "dl-btn-primary"
                              }`}
                            onClick={() =>
                              toggleBillPaid(item.bill!, item.dueDate, {
                                now,
                                logToSpend: autoLogPaidBills,
                                spendId: uid(),
                                at: nowTime(now),
                              })
                            }
                          >
                            {item.paid ? (
                              <>
                                <Check className="h-3 w-3" /> Paid
                              </>
                            ) : (
                              "Mark paid"
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              moneyStore.update((s) => ({
                                ...s,
                                bills: s.bills.filter((x) => x.id !== item.bill!.id),
                              }))
                            }
                            aria-label={`Delete ${item.name}`}
                            className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}

                      {item.loan && item.installment && (
                        <button
                          type="button"
                          disabled={item.paid}
                          className={`dl-btn h-8 shrink-0 px-2.5 text-[10.5px] ${item.paid ? "dl-btn-ghost" : "dl-btn-primary"
                            }`}
                          onClick={() =>
                            markLoanInstallmentPaid(item.loan!.id, item.installment!, {
                              now,
                              spendId: uid(),
                              at: nowTime(now),
                            })
                          }
                        >
                          {item.paid ? (
                            <>
                              <Check className="h-3 w-3" /> Paid
                            </>
                          ) : (
                            "Pay EMI"
                          )}
                        </button>
                      )}

                      {item.loan && !item.installment && (
                        <button
                          type="button"
                          disabled={item.paid}
                          className={`dl-btn h-8 shrink-0 px-2.5 text-[10.5px] ${item.paid ? "dl-btn-ghost" : "dl-btn-primary"
                            }`}
                          onClick={() =>
                            recordQuickLoanPayment(item.loan!, item.dateKey, item.amount, {
                              now,
                              spendId: uid(),
                              at: nowTime(now),
                            })
                          }
                        >
                          {item.paid ? (
                            <>
                              <Check className="h-3 w-3" /> Paid
                            </>
                          ) : (
                            "Log paid"
                          )}
                        </button>
                      )}

                      {item.card && (
                        <button
                          type="button"
                          disabled={item.paid}
                          className={`dl-btn h-8 shrink-0 px-2.5 text-[10.5px] ${item.paid ? "dl-btn-ghost" : "dl-btn-primary"
                            }`}
                          onClick={() =>
                            recordQuickCardPayment(item.card!, item.amount, { now, txId: uid() })
                          }
                        >
                          {item.paid ? (
                            <>
                              <Check className="h-3 w-3" /> Paid
                            </>
                          ) : (
                            "Pay card"
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>
                {selectedDate
                  ? "No bills, loan installments, or card payments scheduled on this date."
                  : "Nothing scheduled in this window. Add an upcoming bill below or set due dates on your loans and cards."}
              </Empty>
            )}
          </div>

          {/* Upgraded Calendar */}
          <div className="rounded-[20px] border p-3 sm:p-4" style={{ borderColor: "var(--dl-line)" }}>
            <div className="mb-3 flex items-center justify-between gap-1">
              <button
                type="button"
                className="dl-btn dl-btn-ghost h-8 w-8 px-0"
                aria-label="Previous month"
                onClick={() =>
                  setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1, 12))
                }
              >
                <ArrowLeft className="mx-auto h-4 w-4" />
              </button>
              <div className="flex items-center gap-1.5">
                <p className="text-[13px] font-semibold">
                  {calendarMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
                </p>
                {!isViewingCurrentCalendarMonth && (
                  <button
                    type="button"
                    onClick={() =>
                      setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1, 12))
                    }
                    className="rounded-full bg-[var(--dl-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--dl-primary)]"
                  >
                    Today
                  </button>
                )}
              </div>
              <button
                type="button"
                className="dl-btn dl-btn-ghost h-8 w-8 px-0"
                aria-label="Next month"
                onClick={() =>
                  setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1, 12))
                }
              >
                <ArrowRight className="mx-auto h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 text-center">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <span key={day} className="pb-2 text-[10px] font-semibold text-[var(--dl-ink-3)]">
                  {day}
                </span>
              ))}
              {calendarDays.map((date) => {
                const key = moneyDateKey(date);
                const inMonth = date.getMonth() === calendarMonth.getMonth();
                const isToday = key === todayKey;
                const selected = key === selectedDate;
                const dayItems = (calendarItemsByDate.get(key) ?? []).filter(matchesSourceFilter);
                const hasOverdue = dayItems.some((i) => i.status === "overdue");
                const hasUnpaid = dayItems.some((i) => !i.paid);
                const hasPaidOnly = dayItems.length > 0 && !hasUnpaid;
                const dotColor = selected
                  ? "white"
                  : hasOverdue
                    ? TONE.coral.ink
                    : hasUnpaid
                      ? TONE.sun.ink
                      : hasPaidOnly
                        ? TONE.green.ink
                        : null;

                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() => setSelectedDate((current) => (current === key ? null : key))}
                    aria-pressed={selected}
                    aria-label={date.toLocaleDateString(undefined, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                    className="relative mx-auto flex h-9 w-9 items-center justify-center rounded-full text-[12px] transition-colors"
                    style={{
                      background: selected ? "var(--dl-primary)" : "transparent",
                      color: selected ? "white" : inMonth ? "var(--dl-ink)" : "var(--dl-ink-3)",
                      opacity: inMonth ? 1 : 0.45,
                      boxShadow:
                        isToday && !selected ? "inset 0 0 0 1.5px var(--dl-primary)" : undefined,
                      fontWeight: isToday || selected ? 700 : 500,
                    }}
                  >
                    <span>{date.getDate()}</span>
                    {dotColor && (
                      <span
                        className="absolute bottom-1 h-1.5 w-1.5 rounded-full"
                        style={{ background: dotColor }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-center gap-3 text-[10px] text-[var(--dl-ink-3)]">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: TONE.coral.ink }} />
                Overdue
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: TONE.sun.ink }} />
                Due
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: TONE.green.ink }} />
                Paid
              </span>
            </div>
          </div>
        </div>

        {/* Multi-cadence & category-aware estimate form */}
        <form
          onSubmit={addBill}
          className="mt-4 grid gap-2 border-t pt-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(95px,0.7fr)_125px_125px_115px_115px_auto]"
          style={{ borderColor: "var(--dl-line)" }}
        >
          <input
            className="dl-input h-9 min-w-0"
            placeholder="Upcoming expense or bill"
            value={billName}
            onChange={(e) => setBillName(e.target.value)}
            aria-label="Expense name"
          />
          <input
            className="dl-input h-9 min-w-0"
            type="number"
            min="0.01"
            step="0.01"
            placeholder="Amount"
            value={billAmount}
            onChange={(e) => setBillAmount(e.target.value)}
            aria-label="Estimated amount"
          />
          <select
            className="dl-input dl-select h-9"
            value={billCadence}
            onChange={(e) => setBillCadence(e.target.value as BillCadence)}
            aria-label="Repeat cadence"
          >
            {(Object.keys(CADENCE_LABELS) as BillCadence[]).map((cad) => (
              <option key={cad} value={cad}>
                {CADENCE_LABELS[cad]}
              </option>
            ))}
          </select>
          {billCadence === "monthly" ? (
            <input
              className="dl-input h-9 min-w-0"
              type="number"
              min="1"
              max="31"
              placeholder="Due day (1–31)"
              value={billDay}
              onChange={(e) => setBillDay(e.target.value)}
              aria-label="Due day of month"
            />
          ) : (
            <input
              className="dl-input h-9 min-w-0"
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              aria-label="Next due date"
            />
          )}
          <select
            className="dl-input dl-select h-9"
            value={billKind}
            onChange={(e) => setBillKind(e.target.value as Bill["kind"])}
            aria-label="Estimate type"
          >
            <option value="bill">Bill</option>
            <option value="sub">Subscription</option>
          </select>
          <select
            className="dl-input dl-select h-9"
            value={billCat}
            onChange={(e) => setBillCat(e.target.value as Cat)}
            aria-label="Expense category"
          >
            {CAT_ORDER.map((cat) => (
              <option key={cat} value={cat}>
                {CATS[cat].label}
              </option>
            ))}
          </select>
          <button className="dl-btn dl-btn-ghost h-9" disabled={!billFormValid}>
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <CardHeading
            tone="blue"
            icon={<CreditCardIcon className="h-5 w-5" />}
            title="Credit cards & loans"
            subtitle={`${money(totalDebt)} outstanding${monthlyDebtPayments
                ? ` · ${money(monthlyDebtPayments)} minimum payments / month`
                : " · add your accounts below"
              }`}
          />
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              className="dl-btn dl-btn-ghost h-9 px-3 text-xs"
              onClick={() => setShowCardForm(true)}
            >
              <Plus className="h-3.5 w-3.5" /> Add credit card
            </button>
            <button
              type="button"
              className="dl-btn dl-btn-ghost h-9 px-3 text-xs"
              onClick={() => setShowLoanForm(true)}
            >
              <Plus className="h-3.5 w-3.5" /> Add loan
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4">
          <div className="rounded-2xl border p-4" style={{ borderColor: "var(--dl-line)" }}>
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
              <CreditCardIcon className="h-4 w-4 text-[var(--dl-primary)]" />
              Credit cards
            </h3>
            {state.creditCards.length ? (
              <div className="mb-3 divide-y" style={{ borderColor: "var(--dl-line)" }}>
                {state.creditCards.map((card) => (
                  <CreditCardRow
                    key={card.id}
                    card={card}
                    now={now}
                    onUpdate={(updated) =>
                      moneyStore.update((s) => ({
                        ...s,
                        creditCards: s.creditCards.map((x) => (x.id === card.id ? updated : x)),
                      }))
                    }
                    onTransaction={(transaction) => {
                      const delta =
                        transaction.type === "payment" ? -transaction.amount : transaction.amount;
                      const updated = {
                        ...card,
                        balance: Math.max(0, card.balance + delta),
                        transactions: [...(card.transactions ?? []), transaction],
                      };
                      moneyStore.update((s) => ({
                        ...s,
                        creditCards: s.creditCards.map((x) => (x.id === card.id ? updated : x)),
                      }));
                      if (transaction.type !== "payment") {
                        recordSpend({
                          id: uid(),
                          label: `${card.name}: ${transaction.note || transaction.type}`,
                          amount: transaction.amount,
                          cat:
                            transaction.category ??
                            (transaction.type === "purchase" ? "shopping" : "home"),
                          at: nowTime(now),
                          date: transaction.date,
                        });
                      }
                    }}
                    onDelete={() =>
                      moneyStore.update((s) => ({
                        ...s,
                        creditCards: s.creditCards.filter((x) => x.id !== card.id),
                      }))
                    }
                  />
                ))}
              </div>
            ) : (
              <Empty>
                No credit cards added yet. Their purchases and statement charges can be included in
                monthly spend.
              </Empty>
            )}
          </div>
          <div className="rounded-2xl border p-4" style={{ borderColor: "var(--dl-line)" }}>
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
              <Landmark className="h-4 w-4 text-[var(--dl-primary)]" />
              Loans
            </h3>
            {state.loans.length ? (
              <div className="mb-3 divide-y" style={{ borderColor: "var(--dl-line)" }}>
                {state.loans.map((loan) => (
                  <LoanRow
                    key={loan.id}
                    loan={loan}
                    now={now}
                    onUpdate={(updated) =>
                      moneyStore.update((s) => ({
                        ...s,
                        loans: s.loans.map((x) => (x.id === loan.id ? updated : x)),
                      }))
                    }
                    onPayInstallment={(installment) =>
                      markLoanInstallmentPaid(loan.id, installment, {
                        now,
                        spendId: uid(),
                        at: nowTime(now),
                      })
                    }
                    onDelete={() =>
                      moneyStore.update((s) => ({
                        ...s,
                        loans: s.loans.filter((x) => x.id !== loan.id),
                      }))
                    }
                  />
                ))}
              </div>
            ) : (
              <Empty>
                Add a loan to set repayment dates and record each installment in monthly spending.
              </Empty>
            )}
          </div>
        </div>
      </section>

      {showCardForm && (
        <AccountModal title="Add credit card" onClose={() => setShowCardForm(false)}>
          <form onSubmit={addCreditCard} className="grid gap-3 sm:grid-cols-2">
            <input className="dl-input h-10 min-w-0" placeholder="Card name" aria-label="Credit card name" value={cardDraft.name} onChange={(e) => setCardDraft((s) => ({ ...s, name: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" placeholder="Bank / issuer" aria-label="Credit card issuer" value={cardDraft.issuer} onChange={(e) => setCardDraft((s) => ({ ...s, issuer: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Current balance" aria-label="Credit card balance" value={cardDraft.balance} onChange={(e) => setCardDraft((s) => ({ ...s, balance: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" type="number" min="0.01" step="0.01" placeholder="Credit limit" aria-label="Credit limit" value={cardDraft.limit} onChange={(e) => setCardDraft((s) => ({ ...s, limit: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" type="number" min="1" max="31" placeholder="Due day (optional)" aria-label="Card due day of month" value={cardDraft.dueDay} onChange={(e) => setCardDraft((s) => ({ ...s, dueDay: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Minimum payment (default 5%)" aria-label="Card minimum payment (defaults to 5% of balance)" value={cardDraft.minimumPayment} onChange={(e) => setCardDraft((s) => ({ ...s, minimumPayment: e.target.value }))} />
            <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Cycle anchor date<input className="dl-input mt-1 h-10 w-full text-[12px]" type="date" value={cardDraft.cycleStartDate} onChange={(e) => setCardDraft((s) => ({ ...s, cycleStartDate: e.target.value }))} /></label>
            <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Cycle days<input className="dl-input mt-1 h-10 w-full text-[12px]" type="number" min="1" value={cardDraft.cycleDays} onChange={(e) => setCardDraft((s) => ({ ...s, cycleDays: e.target.value }))} /></label>
            <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">Grace days<input className="dl-input mt-1 h-10 w-full text-[12px]" type="number" min="0" value={cardDraft.graceDays} onChange={(e) => setCardDraft((s) => ({ ...s, graceDays: e.target.value }))} /></label>
            <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">APR %<input className="dl-input mt-1 h-10 w-full text-[12px]" type="number" min="0" step="0.01" placeholder="42" value={cardDraft.interestRate} onChange={(e) => setCardDraft((s) => ({ ...s, interestRate: e.target.value }))} /></label>
            <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
              <button type="button" className="dl-btn dl-btn-ghost h-10 px-4" onClick={() => setShowCardForm(false)}>Cancel</button>
              <button className="dl-btn dl-btn-primary h-10 px-4" disabled={!cardDraft.name.trim() || Number(cardDraft.balance) < 0 || Number(cardDraft.limit) <= 0}><Plus className="h-3.5 w-3.5" /> Add credit card</button>
            </div>
          </form>
        </AccountModal>
      )}

      {showLoanForm && (
        <AccountModal title="Add loan" onClose={() => setShowLoanForm(false)}>
          <form onSubmit={addLoan} className="grid gap-3 sm:grid-cols-2">
            <input className="dl-input h-10 min-w-0" placeholder="Loan name" aria-label="Loan name" value={loanDraft.name} onChange={(e) => setLoanDraft((s) => ({ ...s, name: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" placeholder="Bank / lender" aria-label="Loan lender" value={loanDraft.lender} onChange={(e) => setLoanDraft((s) => ({ ...s, lender: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Outstanding balance" aria-label="Loan balance" value={loanDraft.balance} onChange={(e) => setLoanDraft((s) => ({ ...s, balance: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Monthly payment" aria-label="Loan monthly payment" value={loanDraft.monthlyPayment} onChange={(e) => setLoanDraft((s) => ({ ...s, monthlyPayment: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" type="number" min="1" max="31" placeholder="Due day (optional)" aria-label="Loan due day of month" value={loanDraft.dueDay} onChange={(e) => setLoanDraft((s) => ({ ...s, dueDay: e.target.value }))} />
            <input className="dl-input h-10 min-w-0" type="number" min="0" step="0.01" placeholder="Interest rate % (optional)" aria-label="Loan interest rate" value={loanDraft.interestRate} onChange={(e) => setLoanDraft((s) => ({ ...s, interestRate: e.target.value }))} />
            <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
              <button type="button" className="dl-btn dl-btn-ghost h-10 px-4" onClick={() => setShowLoanForm(false)}>Cancel</button>
              <button className="dl-btn dl-btn-primary h-10 px-4" disabled={!loanDraft.name.trim() || Number(loanDraft.balance) < 0}><Plus className="h-3.5 w-3.5" /> Add loan</button>
            </div>
          </form>
        </AccountModal>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3 px-1">
          <div>
            <p className="dl-eyebrow">Savings goals</p>
            <h2 className="dl-display mt-1 text-[28px]">A jar for each dream.</h2>
          </div>
          <a href="#plans" className="flex items-center gap-1 text-[12px] font-semibold text-[var(--dl-primary)]">
            View plans <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
        {state.jars.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {state.jars.map((jar) => {
              const pct = jar.goal > 0 ? Math.min(100, (jar.saved / jar.goal) * 100) : 0;
              return (
                <div key={jar.id} className="dl-card flex min-w-0 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: TONE[jar.tone].soft, color: TONE[jar.tone].ink }}>
                        <Wallet className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="dl-display truncate text-[21px]">{jar.name}</h3>
                        <p className="text-[11.5px] text-[var(--dl-ink-3)]">{jar.monthly ? `${money(jar.monthly)} / month` : "Savings goal"}</p>
                      </div>
                    </div>
                    <span className="text-[14px] font-bold" style={{ color: TONE[jar.tone].ink }}>{Math.round(pct)}%</span>
                  </div>
                  <div className="relative mt-4 flex h-[145px] items-end justify-center overflow-hidden rounded-[20px]" style={{ background: TONE[jar.tone].soft }}>
                    <SavingsJar pct={pct} tone={jar.tone} saved={jar.saved} goal={jar.goal} />
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--dl-track)]">
                    <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: TONE[jar.tone].ink }} />
                  </div>
                  <div className="mt-2 flex justify-between text-[12px]">
                    <span><strong>{money(jar.saved)}</strong> of {money(jar.goal)}</span>
                    <button onClick={() => moneyStore.update((s) => ({ ...s, jars: s.jars.filter((x) => x.id !== jar.id) }))} aria-label={`Delete ${jar.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    <button className="dl-btn dl-btn-ghost h-8 px-1 text-[11px]" onClick={() => contribute(jar, 25)}>+{money(25)}</button>
                    <button className="dl-btn dl-btn-ghost h-8 px-1 text-[11px]" onClick={() => contribute(jar, 100)}>+{money(100)}</button>
                    <button className="dl-btn dl-btn-primary h-8 px-1 text-[11px]" disabled={!jar.monthly} onClick={() => contribute(jar, jar.monthly)}><Plus className="h-3 w-3" /> {money(jar.monthly)}</button>
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <input className="dl-input h-8 min-w-0 flex-1" type="number" min="0.01" step="0.01" placeholder="Other amount" value={contribution[jar.id] ?? ""} onChange={(e) => setContribution((s) => ({ ...s, [jar.id]: e.target.value }))} aria-label={`Contribution to ${jar.name}`} />
                    <button className="dl-btn dl-btn-ghost h-8 px-3" disabled={Number(contribution[jar.id]) <= 0} onClick={() => contribute(jar, Number(contribution[jar.id]))}>Add</button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="dl-card p-5">
            <Empty>No savings goals yet. Add a jar below to start tracking a goal.</Empty>
          </div>
        )}
        <form onSubmit={addJar} className="dl-card mt-4 grid gap-2 p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(100px,0.8fr)_minmax(100px,0.8fr)_auto]">
          <input className="dl-input h-9 min-w-0" placeholder="Savings goal" value={jarName} onChange={(e) => setJarName(e.target.value)} aria-label="Savings goal name" />
          <input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Target amount" value={jarGoal} onChange={(e) => setJarGoal(e.target.value)} aria-label="Savings goal target" />
          <input className="dl-input h-9 min-w-0" type="number" min="0" step="0.01" placeholder="Monthly contribution (optional)" value={jarMonthly} onChange={(e) => setJarMonthly(e.target.value)} aria-label="Monthly contribution" />
          <button className="dl-btn dl-btn-primary h-9" disabled={!jarName.trim() || Number(jarGoal) <= 0}><Plus className="h-3.5 w-3.5" /> Add jar</button>
        </form>
      </section>

      <section className="dl-card p-5 sm:p-6">
        <CardHeading
          tone="sky"
          icon={<CircleDollarSign className="h-5 w-5" />}
          title="Six months of spending"
          subtitle={
            history.length
              ? `Averaging ${money(history.reduce((sum, x) => sum + x.spent, 0) / history.length)} a month`
              : "Spending history will build as you log receipts"
          }
        />
        {history.length ? (
          <div className="relative mt-5 h-[230px] overflow-hidden">
            <div className="absolute inset-0 flex flex-col justify-between">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="border-t border-[var(--dl-line)]" />
              ))}
            </div>
            <svg viewBox="0 0 600 200" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <defs>
                <linearGradient id="moneyLine" x1="0" x2="1">
                  <stop stopColor="#3654ed" />
                  <stop offset="1" stopColor="#a24cf4" />
                </linearGradient>
              </defs>
              {state.monthBudget > 0 && (
                <line
                  x1="0"
                  x2="600"
                  y1={200 - (state.monthBudget / historyMax) * 180}
                  y2={200 - (state.monthBudget / historyMax) * 180}
                  stroke="#e5486a"
                  strokeWidth="2"
                  strokeDasharray="7 6"
                />
              )}
              {history.length > 1 && (
                <polyline
                  points={history
                    .map((m, i) => `${(i * 600) / (history.length - 1)},${200 - (m.spent / historyMax) * 180}`)
                    .join(" ")}
                  fill="none"
                  stroke="url(#moneyLine)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {history.map((m, i) => (
                <circle
                  key={i}
                  cx={history.length === 1 ? 300 : (i * 600) / (history.length - 1)}
                  cy={200 - (m.spent / historyMax) * 180}
                  r="5"
                  fill="white"
                  stroke="#6d57ee"
                  strokeWidth="3"
                />
              ))}
            </svg>
            <div className="absolute inset-x-0 bottom-0 flex justify-between">
              {history.map((m, i) => (
                <span key={`${m.m}-${i}`} className="text-[10px] text-[var(--dl-ink-3)]">{m.m}</span>
              ))}
            </div>
          </div>
        ) : (
          <Empty>No monthly history yet. Once you log spending, this chart will show how each month compares.</Empty>
        )}
        <div className="mt-4 grid max-w-xl grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-3" style={{ borderColor: "var(--dl-line)" }}>
          <label className="text-[11px] font-semibold text-[var(--dl-ink-3)]">
            Monthly budget
            <input
              className="dl-input mt-1 h-9 w-full text-[13px]"
              type="number"
              min="0"
              step="1"
              value={state.monthBudget || ""}
              placeholder="Set monthly budget"
              onChange={(e) =>
                moneyStore.update((s) => ({ ...s, monthBudget: Math.max(0, Number(e.target.value) || 0) }))
              }
            />
          </label>
          <div className="hidden items-end text-[11px] text-[var(--dl-ink-3)] sm:flex">
            {state.monthBudget ? `Budget ${money(state.monthBudget)}` : "Set a monthly budget to compare"}
          </div>
        </div>
      </section>
    </div>
  );
}

function CreditCardRow({
  card,
  now,
  onUpdate,
  onTransaction,
  onDelete,
}: {
  card: CreditCard;
  now: Date;
  onUpdate: (card: CreditCard) => void;
  onTransaction: (transaction: CreditTransaction) => void;
  onDelete: () => void;
}) {
  const todayKey = moneyDateKey(now);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(card);
  const [type, setType] = useState<CreditTransaction["type"]>("purchase");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayKey);
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<Cat>("shopping");

  const { graceDays, cycleStart, cycleEnd, paymentDue, inPrevGrace } = getCardCycleInfo(card, todayKey);
  const allTransactions = card.transactions ?? [];
  const cyclePurchases = allTransactions
    .filter((t) => t.type === "purchase" && t.date >= cycleStart && t.date <= cycleEnd)
    .reduce((sum, t) => sum + t.amount, 0);
  const cycleCharges = allTransactions
    .filter((t) => (t.type === "interest" || t.type === "fee") && t.date >= cycleStart && t.date <= cycleEnd)
    .reduce((sum, t) => sum + t.amount, 0);
  const cyclePayments = allTransactions
    .filter((t) => t.type === "payment" && t.date >= cycleStart && t.date <= paymentDue)
    .reduce((sum, t) => sum + t.amount, 0);
  const utilization = card.limit > 0 ? Math.min(100, (card.balance / card.limit) * 100) : 0;

  function submitTransaction(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0 || !date || (type === "payment" && value > card.balance)) {
      return;
    }
    onTransaction({
      id: uid(),
      type,
      amount: value,
      date,
      note: note.trim() || type[0].toUpperCase() + type.slice(1),
      category: type === "purchase" ? category : undefined,
    });
    setAmount("");
    setNote("");
  }

  return (
    <article className="py-4">
      {editing ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="dl-input h-8 min-w-0" aria-label="Edit card name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className="dl-input h-8 min-w-0" aria-label="Edit issuer" value={draft.issuer} onChange={(e) => setDraft({ ...draft, issuer: e.target.value })} placeholder="Bank / issuer" />
          <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Edit card balance" value={draft.balance} onChange={(e) => setDraft({ ...draft, balance: Number(e.target.value) })} />
          <input className="dl-input h-8 min-w-0" type="number" min="0.01" step="0.01" aria-label="Edit credit limit" value={draft.limit} onChange={(e) => setDraft({ ...draft, limit: Number(e.target.value) })} />
          <input className="dl-input h-8 min-w-0" type="date" aria-label="Cycle start date" value={draft.cycleStartDate ?? ""} onChange={(e) => setDraft({ ...draft, cycleStartDate: e.target.value })} />
          <input className="dl-input h-8 min-w-0" type="number" min="1" aria-label="Billing cycle days" value={draft.cycleDays ?? 30} onChange={(e) => setDraft({ ...draft, cycleDays: Number(e.target.value) })} />
          <input className="dl-input h-8 min-w-0" type="number" min="0" aria-label="Grace period days" value={draft.graceDays ?? 15} onChange={(e) => setDraft({ ...draft, graceDays: Number(e.target.value) })} />
          <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Card APR percent" value={draft.interestRate ?? 42} onChange={(e) => setDraft({ ...draft, interestRate: Number(e.target.value) })} placeholder="APR %" />
          <input className="dl-input h-8 min-w-0" type="number" min="1" max="31" aria-label="Card due day of month" value={draft.dueDay ?? ""} onChange={(e) => setDraft({ ...draft, dueDay: e.target.value ? Number(e.target.value) : null })} placeholder="Due day" />
          <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Minimum card payment" value={draft.minimumPayment} onChange={(e) => setDraft({ ...draft, minimumPayment: Number(e.target.value) })} placeholder="Minimum payment" />
          <div className="flex gap-2 sm:col-span-2">
            <button className="dl-btn dl-btn-primary h-8 px-3" disabled={!draft.name.trim() || draft.limit <= 0} onClick={() => { onUpdate(draft); setEditing(false); }}>Save card</button>
            <button className="dl-btn dl-btn-ghost h-8 px-3" onClick={() => { setDraft(card); setEditing(false); }}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: TONE.blue.soft, color: TONE.blue.ink }}><CreditCardIcon className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{card.name}</span>
              <span className="block text-[11px] text-[var(--dl-ink-3)]">{card.issuer || "Credit card"} · {money(card.balance)} owed of {money(card.limit)}</span>
            </span>
            <button className="text-[11px] font-semibold text-[var(--dl-primary)]" onClick={() => { setDraft(card); setEditing(true); }}>Edit</button>
            <button onClick={onDelete} aria-label={`Delete ${card.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--dl-track)]"><div className="h-full rounded-full bg-[var(--dl-primary)]" style={{ width: `${utilization}%` }} /></div>
          <p className="mt-2 text-[11px] text-[var(--dl-ink-2)]">
            Cycle: {cycleStart}–{cycleEnd} · {graceDays}-day grace · {inPrevGrace ? `last statement due ${paymentDue}` : `payment due ${paymentDue}`}
            {` · APR ${card.interestRate ?? 42}%`}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <SmallMetric label="Purchases" value={money(cyclePurchases)} note="this cycle" tone="sky" />
            <SmallMetric label="Interest & fees" value={money(cycleCharges)} note="this cycle" tone="coral" />
            <SmallMetric label="Payments" value={money(cyclePayments)} note="this cycle" tone="green" />
          </div>
          <p className="mt-2 text-[10px] text-[var(--dl-ink-3)]">
            Estimated interest: {money(cyclePurchases * ((card.interestRate ?? 42) / 100) * (card.cycleDays ?? 30) / 365)} ({card.cycleDays ?? 30} days) · Typical minimum due: {money(card.minimumPayment || card.balance * 0.05)} (5.0% of balance)
          </p>
          <form onSubmit={submitTransaction} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
            <select className="dl-input dl-select h-9" aria-label="Credit card activity type" value={type} onChange={(e) => setType(e.target.value as CreditTransaction["type"])}>
              <option value="purchase">Purchase</option>
              <option value="payment">Payment</option>
              <option value="interest">Statement interest</option>
              <option value="fee">Fee</option>
            </select>
            <input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Amount" aria-label="Credit card activity amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <input className="dl-input h-9 min-w-0" type="date" aria-label="Credit card activity date" value={date} onChange={(e) => setDate(e.target.value)} />
            {type === "purchase" ? (
              <>
                <input className="dl-input h-9 min-w-0" placeholder="Purchase name" aria-label="Purchase name" value={note} onChange={(e) => setNote(e.target.value)} />
                <select className="dl-input dl-select h-9" aria-label="Purchase category" value={category} onChange={(e) => setCategory(e.target.value as Cat)}>
                  {CAT_ORDER.map((cat) => <option value={cat} key={cat}>{CATS[cat].label}</option>)}
                </select>
              </>
            ) : (
              <input className="dl-input h-9 min-w-0" placeholder="Note (optional)" aria-label="Credit card activity note" value={note} onChange={(e) => setNote(e.target.value)} />
            )}
            <button className="dl-btn dl-btn-ghost h-9" disabled={Number(amount) <= 0 || (type === "purchase" && !note.trim()) || (type === "payment" && Number(amount) > card.balance)}><Plus className="h-3.5 w-3.5" /> Log</button>
          </form>
          <p className="mt-1 text-[10px] text-[var(--dl-ink-3)]">Estimated interest uses cycle purchases × APR × cycle days ÷ 365. Purchases and statement charges count toward monthly spend; payments lower the card balance.</p>
          {(card.transactions?.length ?? 0) > 0 && (
            <div className="mt-2 rounded-xl bg-[var(--dl-surface-2)] px-3 py-1">
              {[...(card.transactions ?? [])].slice(-3).reverse().map((transaction) => (
                <div key={transaction.id} className="flex justify-between gap-2 border-b py-1.5 text-[10.5px] last:border-0" style={{ borderColor: "var(--dl-line)" }}>
                  <span className="truncate">{transaction.date} · {transaction.note}</span>
                  <strong>{transaction.type === "payment" ? "−" : "+"}{money(transaction.amount)}</strong>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </article>
  );
}

function LoanRow({
  loan,
  now,
  onUpdate,
  onPayInstallment,
  onDelete,
}: {
  loan: Loan;
  now: Date;
  onUpdate: (loan: Loan) => void;
  onPayInstallment: (installment: LoanInstallment) => void;
  onDelete: () => void;
}) {
  const todayKey = moneyDateKey(now);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(loan);
  const [dueDate, setDueDate] = useState(todayKey);
  const [amount, setAmount] = useState(loan.monthlyPayment ? String(loan.monthlyPayment) : "");
  const [principal, setPrincipal] = useState(loan.monthlyPayment ? String(loan.monthlyPayment) : "");
  const [installmentCount, setInstallmentCount] = useState("1");
  const schedule = loan.schedule ?? [];

  function addInstallment(e: React.FormEvent) {
    e.preventDefault();
    const value = Number(amount);
    const principalValue = Number(principal);
    const count = Math.max(1, Math.min(360, Number(installmentCount) || 1));
    if (!dueDate || !Number.isFinite(value) || value <= 0 || !Number.isFinite(principalValue) || principalValue < 0 || principalValue > value) {
      return;
    }
    const start = parseDateKey(dueDate);
    const added = Array.from({ length: count }, (_, index) => {
      const scheduledDate = moneyDateKey(clampedMonthDate(start.getFullYear(), start.getMonth() + index, start.getDate()));
      return { id: uid(), dueDate: scheduledDate, amount: value, principal: principalValue, paid: false };
    });
    onUpdate({
      ...loan,
      schedule: [...schedule, ...added].sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    });
    setAmount(loan.monthlyPayment ? String(loan.monthlyPayment) : "");
    setPrincipal(loan.monthlyPayment ? String(loan.monthlyPayment) : "");
  }

  return (
    <article className="py-4">
      <div className="flex items-start gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: TONE.violet.soft, color: TONE.violet.ink }}><Landmark className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{loan.name}</span>
          <span className="block text-[11px] text-[var(--dl-ink-3)]">
            {loan.lender || "Loan"} · {money(loan.balance)} outstanding · {money(loan.monthlyPayment)} planned
            {loan.interestRate ? ` · ${loan.interestRate}% APR` : ""}
          </span>
        </span>
        <button className="text-[11px] font-semibold text-[var(--dl-primary)]" onClick={() => { setDraft(loan); setEditing(!editing); }}>{editing ? "Close" : "Edit"}</button>
        <button onClick={onDelete} aria-label={`Delete ${loan.name}`} className="text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
      {editing && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input className="dl-input h-8 min-w-0" aria-label="Edit loan name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className="dl-input h-8 min-w-0" aria-label="Edit lender" value={draft.lender} onChange={(e) => setDraft({ ...draft, lender: e.target.value })} placeholder="Bank / lender" />
          <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Edit loan balance" value={draft.balance} onChange={(e) => setDraft({ ...draft, balance: Number(e.target.value) })} />
          <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Edit monthly payment" value={draft.monthlyPayment} onChange={(e) => setDraft({ ...draft, monthlyPayment: Number(e.target.value) })} />
          <input className="dl-input h-8 min-w-0" type="number" min="1" max="31" aria-label="Edit loan due day" value={draft.dueDay ?? ""} onChange={(e) => setDraft({ ...draft, dueDay: e.target.value ? Number(e.target.value) : null })} placeholder="Due day" />
          <input className="dl-input h-8 min-w-0" type="number" min="0" step="0.01" aria-label="Edit loan interest rate" value={draft.interestRate} onChange={(e) => setDraft({ ...draft, interestRate: Number(e.target.value) })} />
          <button className="dl-btn dl-btn-primary h-8 px-3 sm:col-span-2" disabled={!draft.name.trim()} onClick={() => { onUpdate(draft); setEditing(false); }}>Save loan</button>
        </div>
      )}
      <form onSubmit={addInstallment} className="mt-3 grid gap-2 sm:grid-cols-[minmax(130px,1fr)_minmax(90px,.8fr)_minmax(100px,.8fr)_90px_auto]">
        <input className="dl-input h-9 min-w-0" type="date" aria-label="First installment due date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        <input className="dl-input h-9 min-w-0" type="number" min="0.01" step="0.01" placeholder="Payment" aria-label="Installment amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className="dl-input h-9 min-w-0" type="number" min="0" step="0.01" placeholder="Principal" aria-label="Installment principal portion" value={principal} onChange={(e) => setPrincipal(e.target.value)} />
        <input className="dl-input h-9 min-w-0" type="number" min="1" max="360" aria-label="Number of monthly installments" value={installmentCount} onChange={(e) => setInstallmentCount(e.target.value)} />
        <button className="dl-btn dl-btn-ghost h-9" disabled={Number(amount) <= 0 || Number(principal) < 0 || Number(principal) > Number(amount)}><Plus className="h-3.5 w-3.5" /> Schedule</button>
      </form>
      {schedule.length > 0 ? (
        <div className="mt-2 rounded-xl bg-[var(--dl-surface-2)] px-3 py-1">
          {schedule.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center gap-2 border-b py-2 last:border-0" style={{ borderColor: "var(--dl-line)" }}>
              <span className="min-w-0 flex-1 text-[11px]">
                <strong>{item.dueDate}</strong> · {money(item.amount)}
                {item.principal !== item.amount ? ` (${money(item.principal)} principal)` : ""}
                {item.paid ? ` · paid ${item.paidDate ?? ""}` : " · due"}
              </span>
              {!item.paid && <button className="dl-btn dl-btn-ghost h-7 px-2.5 text-[10px]" onClick={() => onPayInstallment(item)}>Mark paid</button>}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-[10.5px] text-[var(--dl-ink-3)]">Add each installment with its due date. Marking it paid reduces principal and adds the full payment to monthly spend.</p>
      )}
    </article>
  );
}

function DonutSegments({ categories, total }: { categories: SpendCategoryBreakdown[]; total: number }) {
  const circumference = 2 * Math.PI * 78;
  const segments = categories.reduce<{ item: SpendCategoryBreakdown; length: number; offset: number }[]>((out, item) => {
    const length = total > 0 ? (item.amount / total) * circumference : 0;
    const previous = out[out.length - 1];
    out.push({ item, length, offset: previous ? previous.offset + previous.length : 0 });
    return out;
  }, []);
  return (
    <>
      {segments.map(({ item, length, offset }) => (
        <circle key={item.key} cx="110" cy="110" r="78" fill="none" stroke={item.color} strokeWidth="25" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset} />
      ))}
    </>
  );
}

function SavingsJar({ pct, tone, saved, goal }: { pct: number; tone: Tone; saved: number; goal: number }) {
  const waterHeight = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative mb-2 flex h-[125px] w-[94px] flex-col items-center">
      <div className="z-10 h-4 w-[70px] rounded-md" style={{ background: TONE[tone].ink, boxShadow: "0 4px 8px rgba(14,21,48,.13)" }} />
      <div className="relative -mt-1 flex h-[106px] w-[76px] items-end justify-center overflow-hidden rounded-b-[28px] rounded-t-[16px] border-[3px] border-white/80 bg-white/55 shadow-sm">
        <div className="absolute inset-x-0 bottom-0 transition-[height]" style={{ height: `${waterHeight}%`, background: TONE[tone].ink, opacity: 0.75 }} />
        <div className="relative z-10 mb-7 rounded-lg bg-white/90 px-2 py-1 text-center shadow-sm">
          <span className="block text-[10px] font-bold leading-tight">{money(saved)}</span>
          <span className="block text-[8.5px] text-[var(--dl-ink-3)]">of {money(goal)}</span>
        </div>
        <div className="absolute bottom-1 flex gap-1">
          {[0, 1, 2, 3].map((n) => <span key={n} className="h-2.5 w-4 rounded-[50%] border border-amber-600/30 bg-amber-300" />)}
        </div>
      </div>
    </div>
  );
}

function CardHeading({ tone, icon, title, subtitle }: { tone: Tone; icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: TONE[tone].soft, color: TONE[tone].ink }}>{icon}</span>
      <div className="min-w-0">
        <h2 className="dl-display text-[23px] leading-tight sm:text-[25px]">{title}</h2>
        <p className="mt-0.5 text-[12.5px] text-[var(--dl-ink-2)] sm:text-[13px]">{subtitle}</p>
      </div>
    </div>
  );
}

function SmallMetric({ label, value, note, tone }: { label: string; value: string; note: string; tone: Tone }) {
  return (
    <div className="rounded-2xl p-3" style={{ background: "var(--dl-surface-2)" }}>
      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--dl-ink-3)]">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: TONE[tone].ink }} />
        {label}
      </p>
      <p className="dl-display mt-1 text-[20px] leading-tight">{value}</p>
      <p className="mt-0.5 truncate text-[10.5px] text-[var(--dl-ink-3)]">{note}</p>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-[var(--dl-surface-2)] p-3.5 text-[12.5px] text-[var(--dl-ink-3)]">{children}</p>;
}

function AccountModal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={title} className="dl-card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5 shadow-2xl sm:p-7">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="dl-eyebrow">Account setup</p>
            <h2 className="dl-display mt-1 text-[28px]">{title}</h2>
          </div>
          <button type="button" className="dl-btn dl-btn-ghost h-9 px-3" onClick={onClose}>Close</button>
        </div>
        {children}
      </section>
    </div>
  );
}
