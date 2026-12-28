"use client";

import { registerStore } from "../kv";
import type { Tone } from "../store";

/** Change this to your currency symbol. */
export const CURRENCY = "₹";
const MONEY_LOCALE = CURRENCY === "₹" ? "en-IN" : "en-US";
export const money = (n: number, dp = 0) =>
  `${n < 0 ? "-" : ""}${CURRENCY}${Math.abs(n).toLocaleString(MONEY_LOCALE, {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp,
  })}`;

export type Cat = "food" | "transport" | "fun" | "home" | "health" | "shopping" | "education";
export type BillCadence = "monthly" | "biweekly" | "quarterly" | "yearly" | "once";
export type ForecastHorizon = "7d" | "14d" | "30d" | "month";
export type ForecastFilter = "all" | "bills" | "debt";
export type ForecastSource = "bill" | "sub" | "loan" | "card";
export type ForecastStatus = "overdue" | "due-today" | "upcoming" | "paid";

export const CATS: Record<Cat, { label: string; tone: Tone; color: string }> = {
  food: { label: "Food", tone: "coral", color: "#e5486a" },
  transport: { label: "Transport", tone: "sky", color: "#1d8fe1" },
  fun: { label: "Fun", tone: "violet", color: "#7c5cff" },
  home: { label: "Home", tone: "sun", color: "#f5a700" },
  health: { label: "Health", tone: "green", color: "#0e9f6e" },
  shopping: { label: "Shopping", tone: "pink", color: "#e0559b" },
  education: { label: "Education", tone: "blue", color: "#2f45d6" },
};

export const CADENCE_LABELS: Record<BillCadence, string> = {
  monthly: "Monthly",
  biweekly: "Every 2 weeks",
  quarterly: "Quarterly",
  yearly: "Yearly",
  once: "One-time",
};

export interface Jar {
  id: string;
  name: string;
  goal: number;
  saved: number;
  monthly: number;
  tone: Tone;
  emoji: string;
}

export interface Spend {
  id: string;
  label: string;
  amount: number;
  cat: Cat;
  customCategory?: string;
  at: string; // HH:MM
  date?: string; // YYYY-MM-DD
  /** Links auto-logged bill/loan payments to their source occurrence. */
  sourceRef?: string;
}

export interface Bill {
  id: string;
  name: string;
  amount: number;
  day: number; // day of month it's due (1-31)
  tone: Tone;
  kind: "bill" | "sub";
  /** Legacy field kept synced for backward compatibility. */
  paidMonth: string | null;
  /** Exact occurrence date keys ("YYYY-MM-DD") marked paid. */
  paidKeys?: string[];
  cadence?: BillCadence;
  /** Anchor / first due date ("YYYY-MM-DD") for multi-cadence & new bills. */
  startDate?: string;
  /** Category used when logging a paid bill into monthly spend. */
  cat?: Cat;
}

export interface CreditCard {
  id: string;
  name: string;
  issuer: string;
  balance: number;
  limit: number;
  dueDay: number | null;
  minimumPayment: number;
  cycleStartDate?: string;
  cycleDays?: number;
  graceDays?: number;
  interestRate?: number;
  transactions?: CreditTransaction[];
}

export interface CreditTransaction {
  id: string;
  type: "purchase" | "payment" | "interest" | "fee";
  amount: number;
  date: string;
  note: string;
  category?: Cat;
}

export interface LoanInstallment {
  id: string;
  dueDate: string;
  amount: number;
  principal: number;
  paid: boolean;
  paidDate?: string;
}

export interface Loan {
  id: string;
  name: string;
  lender: string;
  balance: number;
  monthlyPayment: number;
  dueDay: number | null;
  interestRate: number;
  schedule: LoanInstallment[];
}

export interface MoneyState {
  jars: Jar[];
  spends: Spend[];
  bills: Bill[];
  creditCards: CreditCard[];
  loans: Loan[];
  months: { m: string; spent: number }[]; // last 6 months, oldest first
  monthBudget: number;
}

export interface ForecastItem {
  key: string;
  source: ForecastSource;
  name: string;
  meta: string;
  amount: number;
  dueDate: Date;
  dateKey: string;
  days: number;
  paid: boolean;
  status: ForecastStatus;
  tone: Tone;
  /** True for items that hit the monthly spend budget when paid (bills & loans; card purchases already count at swipe). */
  countsTowardBudget: boolean;
  bill?: Bill;
  loan?: Loan;
  installment?: LoanInstallment;
  card?: CreditCard;
}

export interface ForecastSummary {
  horizonDays: number;
  items: ForecastItem[];
  unpaidItems: ForecastItem[];
  overdueItems: ForecastItem[];
  committedCashOutflow: number;
  overdueTotal: number;
  committedBudgetRestOfMonth: number;
  dailyVariablePace: number;
  variableWindowDays: number;
  projectedVariableSpend: number;
}

export const SEED: MoneyState = {
  monthBudget: 0,
  jars: [],
  spends: [],
  bills: [],
  creditCards: [],
  loans: [],
  months: [],
};

export const moneyStore = registerStore<MoneyState>("planner_money_v2", SEED);

const DAY_MS = 86400000;

export const monthKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export const moneyDateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function toNoon(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
}

export function parseDateKey(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function dateAt(date: Date, offsetDays: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offsetDays, 12, 0, 0);
}

export function diffDays(target: Date, base: Date) {
  return Math.round((toNoon(target).getTime() - toNoon(base).getTime()) / DAY_MS);
}

export function clampedMonthDate(year: number, monthIndex: number, day: number) {
  const normalized = new Date(year, monthIndex, 1, 12, 0, 0);
  const lastDay = new Date(normalized.getFullYear(), normalized.getMonth() + 1, 0).getDate();
  return new Date(
    normalized.getFullYear(),
    normalized.getMonth(),
    Math.min(Math.max(1, Math.trunc(day)), lastDay),
    12,
    0,
    0
  );
}

export function addDateDays(dateKey: string, days: number) {
  return moneyDateKey(dateAt(parseDateKey(dateKey), days));
}

export function activeCycleStart(anchor: string, cycleDays: number, todayKey: string) {
  const length = Math.max(1, cycleDays);
  const elapsed = diffDays(parseDateKey(todayKey), parseDateKey(anchor));
  return elapsed < 0 ? anchor : addDateDays(anchor, Math.floor(elapsed / length) * length);
}

export function getCardCycleInfo(card: CreditCard, todayKey: string) {
  const cycleDays = Math.max(1, card.cycleDays ?? 30);
  const graceDays = Math.max(0, card.graceDays ?? 15);
  const anchor = card.cycleStartDate || todayKey;
  const cycleStart = activeCycleStart(anchor, cycleDays, todayKey);
  const cycleEnd = addDateDays(cycleStart, cycleDays - 1);
  const nextPaymentDue = addDateDays(cycleEnd, graceDays);

  const prevStart = addDateDays(cycleStart, -cycleDays);
  const prevEnd = addDateDays(prevStart, cycleDays - 1);
  const prevDue = addDateDays(prevEnd, graceDays);
  const inPrevGrace = prevStart >= anchor && todayKey > prevEnd && todayKey <= prevDue;

  return {
    cycleDays,
    graceDays,
    cycleStart,
    cycleEnd,
    paymentDue: inPrevGrace ? prevDue : nextPaymentDue,
    inPrevGrace,
  };
}

/** Checks whether a specific due occurrence of a bill is paid. */
export function isBillPaidForDate(bill: Bill, dueDate: Date): boolean {
  const key = moneyDateKey(dueDate);
  const mKey = monthKey(dueDate);
  if (bill.paidKeys?.includes(key)) return true;
  if (bill.cadence === "biweekly") return false;
  if (bill.paidKeys?.includes(mKey)) return true;
  return bill.paidMonth === mKey;
}

/** Generates all due dates for a bill within [rangeStart, rangeEnd] inclusive. */
export function billOccurrencesInRange(bill: Bill, rangeStart: Date, rangeEnd: Date): Date[] {
  const start = toNoon(rangeStart);
  const end = toNoon(rangeEnd);
  if (end < start) return [];

  const cadence: BillCadence = bill.cadence ?? "monthly";
  const anchor = bill.startDate ? parseDateKey(bill.startDate) : null;
  const effectiveStart = anchor && anchor > start ? anchor : start;
  if (effectiveStart > end) return [];

  const out: Date[] = [];

  if (cadence === "once") {
    const due = anchor ?? clampedMonthDate(start.getFullYear(), start.getMonth(), bill.day);
    if (due >= start && due <= end) out.push(due);
    return out;
  }

  if (cadence === "biweekly") {
    const base = anchor ?? clampedMonthDate(start.getFullYear(), start.getMonth(), bill.day);
    const kStart = Math.max(0, Math.floor(diffDays(effectiveStart, base) / 14));
    for (let k = kStart; k < kStart + 40; k++) {
      const due = dateAt(base, k * 14);
      if (due > end) break;
      if (due >= effectiveStart) out.push(due);
    }
    return out;
  }

  if (cadence === "quarterly") {
    const base = anchor ?? clampedMonthDate(start.getFullYear(), start.getMonth(), bill.day);
    const monthsDiff =
      (effectiveStart.getFullYear() - base.getFullYear()) * 12 +
      (effectiveStart.getMonth() - base.getMonth());
    const kStart = Math.max(0, Math.floor(monthsDiff / 3) - 1);
    for (let k = kStart; k < kStart + 20; k++) {
      const due = clampedMonthDate(base.getFullYear(), base.getMonth() + k * 3, bill.day);
      if (due > end) break;
      if (due >= effectiveStart) out.push(due);
    }
    return out;
  }

  if (cadence === "yearly") {
    const base = anchor ?? clampedMonthDate(start.getFullYear(), start.getMonth(), bill.day);
    const firstYear = Math.max(base.getFullYear(), effectiveStart.getFullYear());
    for (let year = firstYear; year <= end.getFullYear(); year++) {
      const due = clampedMonthDate(year, base.getMonth(), bill.day);
      if (due >= effectiveStart && due <= end) out.push(due);
    }
    return out;
  }

  // Default: monthly
  const cursor = new Date(effectiveStart.getFullYear(), effectiveStart.getMonth(), 1, 12, 0, 0);
  const limit = new Date(end.getFullYear(), end.getMonth(), 1, 12, 0, 0);
  while (cursor <= limit) {
    const due = clampedMonthDate(cursor.getFullYear(), cursor.getMonth(), bill.day);
    if (due >= effectiveStart && due <= end) out.push(due);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return out;
}

/** The next date a bill falls due, today included. */
export function nextDue(day: number, now = new Date()) {
  const today = toNoon(now);
  let due = clampedMonthDate(today.getFullYear(), today.getMonth(), day);
  if (due < today) due = clampedMonthDate(today.getFullYear(), today.getMonth() + 1, day);
  return due;
}

/** Days until a bill is next due (0 = today). */
export function daysUntil(day: number, now = new Date()) {
  return diffDays(nextDue(day, now), now);
}

/** Legacy helper: true when the bill's next upcoming occurrence is marked paid. */
export const isPaid = (b: Bill, now = new Date()) => {
  const occurrences = billOccurrencesInRange(b, toNoon(now), dateAt(now, 370));
  const target = occurrences[0] ?? nextDue(b.day, now);
  return isBillPaidForDate(b, target);
};

function statusFor(days: number, paid: boolean): ForecastStatus {
  if (paid) return "paid";
  if (days < 0) return "overdue";
  if (days === 0) return "due-today";
  return "upcoming";
}

function monthsInSpan(start: Date, end: Date) {
  const months: { year: number; month: number }[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1, 12, 0, 0);
  const limit = new Date(end.getFullYear(), end.getMonth(), 1, 12, 0, 0);
  while (cursor <= limit) {
    months.push({ year: cursor.getFullYear(), month: cursor.getMonth() });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

/** Builds a unified, sorted list of bills, subscriptions, loan EMIs, and card payments in [rangeStart, rangeEnd]. */
export function buildForecastForRange(
  state: MoneyState,
  now: Date,
  rangeStart: Date,
  rangeEnd: Date,
  includeOverdue: boolean
): ForecastItem[] {
  const today = toNoon(now);
  const todayKey = moneyDateKey(today);
  const startNoon = toNoon(rangeStart);
  const endNoon = toNoon(rangeEnd);
  const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0);
  const overdueLookback = dateAt(today, -30);
  const items: ForecastItem[] = [];

  // 1. Bills & subscriptions (all cadences)
  for (const bill of state.bills) {
    const scanStart = includeOverdue
      ? bill.startDate
        ? overdueLookback < startNoon
          ? overdueLookback
          : startNoon
        : currentMonthStart < startNoon
          ? currentMonthStart
          : startNoon
      : startNoon;

    const occurrences = billOccurrencesInRange(bill, scanStart, endNoon);
    const cadence = bill.cadence ?? "monthly";
    const kindLabel = bill.kind === "sub" ? "Subscription" : "Recurring expense";
    const cadenceSuffix = cadence === "monthly" ? "" : ` · ${CADENCE_LABELS[cadence]}`;

    for (const dueDate of occurrences) {
      const days = diffDays(dueDate, today);
      const paid = isBillPaidForDate(bill, dueDate);
      const inRange = dueDate >= startNoon && dueDate <= endNoon;
      const isOverdueUnpaid = includeOverdue && !paid && days < 0;

      if (!inRange && !isOverdueUnpaid) continue;

      const dateKey = moneyDateKey(dueDate);
      items.push({
        key: `bill-${bill.id}-${dateKey}`,
        source: bill.kind === "sub" ? "sub" : "bill",
        name: bill.name,
        meta: `${kindLabel}${cadenceSuffix}`,
        amount: bill.amount,
        dueDate,
        dateKey,
        days,
        paid,
        status: statusFor(days, paid),
        tone: bill.tone,
        countsTowardBudget: true,
        bill,
      });
    }
  }

  // 2. Loans (prefer explicit schedule; fall back to monthlyPayment + dueDay)
  const debtMonths = monthsInSpan(
    includeOverdue && currentMonthStart < startNoon ? currentMonthStart : startNoon,
    endNoon
  );

  for (const loan of state.loans) {
    const schedule = loan.schedule ?? [];
    if (schedule.length > 0) {
      for (const installment of schedule) {
        const dueDate = parseDateKey(installment.dueDate);
        const days = diffDays(dueDate, today);
        const inRange = dueDate >= startNoon && dueDate <= endNoon;
        const isOverdueUnpaid = includeOverdue && !installment.paid && days < 0;
        if (!inRange && !isOverdueUnpaid) continue;

        items.push({
          key: `loan-inst-${loan.id}-${installment.id}`,
          source: "loan",
          name: loan.name,
          meta: loan.lender ? `${loan.lender} · Scheduled EMI` : "Scheduled loan installment",
          amount: installment.amount,
          dueDate,
          dateKey: installment.dueDate,
          days,
          paid: installment.paid,
          status: statusFor(days, installment.paid),
          tone: "violet",
          countsTowardBudget: true,
          loan,
          installment,
        });
      }
    } else if (loan.balance > 0 && loan.monthlyPayment > 0 && loan.dueDay) {
      const paymentAmount = Math.min(loan.balance, loan.monthlyPayment);
      for (const { year, month } of debtMonths) {
        const dueDate = clampedMonthDate(year, month, loan.dueDay);
        const days = diffDays(dueDate, today);
        const dateKey = moneyDateKey(dueDate);
        const targetMonth = monthKey(dueDate);
        const paid = state.spends.some(
          (s) =>
            s.sourceRef === `loan:${loan.id}:${dateKey}` ||
            (s.label === `${loan.name} repayment` &&
              monthKey(s.date ? parseDateKey(s.date) : now) === targetMonth)
        );
        const inRange = dueDate >= startNoon && dueDate <= endNoon;
        const isOverdueUnpaid =
          includeOverdue && !paid && days < 0 && targetMonth === monthKey(today);
        if (!inRange && !isOverdueUnpaid) continue;

        items.push({
          key: `loan-est-${loan.id}-${dateKey}`,
          source: "loan",
          name: loan.name,
          meta: loan.lender ? `${loan.lender} · Estimated loan payment` : "Estimated loan payment",
          amount: paymentAmount,
          dueDate,
          dateKey,
          days,
          paid,
          status: statusFor(days, paid),
          tone: "violet",
          countsTowardBudget: true,
          loan,
        });
      }
    }
  }

  // 3. Credit cards (cash outflow, not double-counted in monthly spend budget)
  for (const card of state.creditCards) {
    const transactions = card.transactions ?? [];
    const expectedAmount =
      card.minimumPayment > 0 ? Math.min(card.balance, card.minimumPayment) : card.balance;

    const pushCardOccurrence = (dueDate: Date) => {
      const dateKey = moneyDateKey(dueDate);
      const windowFrom = addDateDays(dateKey, -25);
      const windowTo = addDateDays(dateKey, 5);
      const paidTowardDue = transactions
        .filter((t) => t.type === "payment" && t.date >= windowFrom && t.date <= windowTo)
        .reduce((sum, t) => sum + t.amount, 0);

      if (card.balance <= 0 && paidTowardDue <= 0) return;

      const paid =
        (card.balance <= 0 && paidTowardDue > 0) ||
        (expectedAmount > 0 && paidTowardDue >= expectedAmount);
      const amount = paid ? paidTowardDue : expectedAmount;
      if (amount <= 0) return;

      const days = diffDays(dueDate, today);
      const inRange = dueDate >= startNoon && dueDate <= endNoon;
      const isOverdueUnpaid =
        includeOverdue && !paid && days < 0 && monthKey(dueDate) === monthKey(today);
      if (!inRange && !isOverdueUnpaid) return;

      const amountNote =
        card.minimumPayment > 0 && card.balance > card.minimumPayment
          ? `Min due · ${money(card.balance)} balance`
          : "Statement balance";

      items.push({
        key: `card-${card.id}-${dateKey}`,
        source: "card",
        name: `${card.name} payment`,
        meta: card.issuer ? `${card.issuer} · ${amountNote}` : `Credit card · ${amountNote}`,
        amount,
        dueDate,
        dateKey,
        days,
        paid,
        status: statusFor(days, paid),
        tone: "blue",
        countsTowardBudget: false,
        card,
      });
    };

    if (card.dueDay) {
      for (const { year, month } of debtMonths) {
        pushCardOccurrence(clampedMonthDate(year, month, card.dueDay));
      }
    } else {
      const cycle = getCardCycleInfo(card, todayKey);
      pushCardOccurrence(parseDateKey(cycle.paymentDue));
    }
  }

  return items.sort((a, b) => {
    const rank = (s: ForecastStatus) =>
      s === "overdue" ? 0 : s === "due-today" ? 1 : s === "upcoming" ? 2 : 3;
    const rankDiff = rank(a.status) - rank(b.status);
    if (rankDiff !== 0) return rankDiff;
    return a.dueDate.getTime() - b.dueDate.getTime();
  });
}

/** Computes horizon totals, rest-of-month budget commitments, and trailing 30-day variable pace. */
export function computeForecastSummary(
  state: MoneyState,
  now: Date,
  horizon: ForecastHorizon,
  filter: ForecastFilter = "all"
): ForecastSummary {
  const today = toNoon(now);
  const daysLeftInMonth = Math.max(
    0,
    new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate()
  );
  const horizonDays =
    horizon === "7d" ? 7 : horizon === "14d" ? 14 : horizon === "30d" ? 30 : daysLeftInMonth;

  const allHorizonItems = buildForecastForRange(state, now, today, dateAt(today, horizonDays), true);
  const matchesFilter = (item: ForecastItem) => {
    if (filter === "all") return true;
    if (filter === "bills") return item.source === "bill" || item.source === "sub";
    return item.source === "loan" || item.source === "card";
  };

  const items = allHorizonItems.filter(matchesFilter);
  const unpaidItems = items.filter((x) => !x.paid);
  const overdueItems = unpaidItems.filter((x) => x.status === "overdue");
  const committedCashOutflow = unpaidItems.reduce((sum, x) => sum + x.amount, 0);
  const overdueTotal = overdueItems.reduce((sum, x) => sum + x.amount, 0);

  const restOfMonthItems = buildForecastForRange(
    state,
    now,
    today,
    dateAt(today, daysLeftInMonth),
    true
  );
  const committedBudgetRestOfMonth = restOfMonthItems
    .filter((x) => !x.paid && x.countsTowardBudget)
    .reduce((sum, x) => sum + x.amount, 0);

  // Rolling 30-day variable spend pace (excludes bills & loan repayments)
  const billNames = new Set(state.bills.map((b) => b.name.trim().toLowerCase()));
  const rollingStart = dateAt(today, -29);
  let variableTotal = 0;
  let earliestVariableDate: Date | null = null;

  for (const s of state.spends) {
    if (s.sourceRef?.startsWith("bill:") || s.sourceRef?.startsWith("loan:")) continue;
    const normalized = s.label.trim().toLowerCase();
    if (billNames.has(normalized) || normalized.endsWith(" repayment")) continue;

    const spendDate = s.date ? parseDateKey(s.date) : today;
    if (spendDate < rollingStart || spendDate > today) continue;
    variableTotal += s.amount;
    if (!earliestVariableDate || spendDate < earliestVariableDate) {
      earliestVariableDate = spendDate;
    }
  }

  const variableWindowDays = earliestVariableDate
    ? Math.min(30, Math.max(1, diffDays(today, earliestVariableDate) + 1))
    : 0;
  const dailyVariablePace = variableWindowDays > 0 ? variableTotal / variableWindowDays : 0;
  const projectedVariableSpend = dailyVariablePace * Math.max(1, horizonDays);

  return {
    horizonDays,
    items,
    unpaidItems,
    overdueItems,
    committedCashOutflow,
    overdueTotal,
    committedBudgetRestOfMonth,
    dailyVariablePace,
    variableWindowDays,
    projectedVariableSpend,
  };
}

function monthShort(dateKey: string) {
  return parseDateKey(dateKey).toLocaleDateString(undefined, { month: "short" });
}

export function recordSpend(spend: Spend) {
  const date = spend.date ?? moneyDateKey();
  const month = monthShort(date);
  moneyStore.update((s) => {
    const existing = s.months.find((x) => x.m === month);
    const months = existing
      ? s.months.map((x) => (x.m === month ? { ...x, spent: x.spent + spend.amount } : x))
      : [...s.months, { m: month, spent: spend.amount }].slice(-6);
    return { ...s, spends: [...s.spends, { ...spend, date }], months };
  });
}

export function removeSpend(id: string, now = new Date()) {
  moneyStore.update((s) => {
    const item = s.spends.find((x) => x.id === id);
    if (!item) return s;
    const month = monthShort(item.date ?? moneyDateKey(now));
    return {
      ...s,
      spends: s.spends.filter((x) => x.id !== id),
      months: s.months.map((x) =>
        x.m === month ? { ...x, spent: Math.max(0, x.spent - item.amount) } : x
      ),
    };
  });
}

/** Toggles a specific bill occurrence paid/unpaid and optionally syncs a linked receipt. */
export function toggleBillPaid(
  bill: Bill,
  dueDate: Date,
  options: { now: Date; logToSpend: boolean; spendId: string; at: string }
) {
  const dueKey = moneyDateKey(dueDate);
  const dueMonth = monthKey(dueDate);
  const wasPaid = isBillPaidForDate(bill, dueDate);
  const sourceRef = `bill:${bill.id}:${dueKey}`;
  const todayKey = moneyDateKey(options.now);

  moneyStore.update((s) => {
    const bills = s.bills.map((b) => {
      if (b.id !== bill.id) return b;
      const existingKeys = new Set(b.paidKeys ?? []);
      if (wasPaid) {
        existingKeys.delete(dueKey);
        existingKeys.delete(dueMonth);
      } else {
        existingKeys.add(dueKey);
      }
      const nextKeys = Array.from(existingKeys).sort();
      const latestKey = nextKeys[nextKeys.length - 1] ?? null;
      return {
        ...b,
        paidKeys: nextKeys,
        paidMonth: wasPaid
          ? b.paidMonth === dueMonth
            ? latestKey?.slice(0, 7) ?? null
            : b.paidMonth
          : dueMonth,
      };
    });

    if (wasPaid) {
      const linked = s.spends.find((sp) => sp.sourceRef === sourceRef);
      if (!linked) return { ...s, bills };
      const m = monthShort(linked.date ?? todayKey);
      return {
        ...s,
        bills,
        spends: s.spends.filter((sp) => sp.id !== linked.id),
        months: s.months.map((x) =>
          x.m === m ? { ...x, spent: Math.max(0, x.spent - linked.amount) } : x
        ),
      };
    }

    if (!options.logToSpend) return { ...s, bills };

    const alreadyLogged = s.spends.some(
      (sp) =>
        sp.sourceRef === sourceRef ||
        (sp.label === bill.name &&
          sp.amount === bill.amount &&
          monthKey(sp.date ? parseDateKey(sp.date) : options.now) === monthKey(options.now))
    );
    if (alreadyLogged) return { ...s, bills };

    const newSpend: Spend = {
      id: options.spendId,
      label: bill.name,
      amount: bill.amount,
      cat: bill.cat ?? (bill.kind === "sub" ? "fun" : "home"),
      at: options.at,
      date: todayKey,
      sourceRef,
    };
    const m = monthShort(todayKey);
    const existingMonth = s.months.find((x) => x.m === m);
    const months = existingMonth
      ? s.months.map((x) => (x.m === m ? { ...x, spent: x.spent + bill.amount } : x))
      : [...s.months, { m, spent: bill.amount }].slice(-6);

    return { ...s, bills, spends: [...s.spends, newSpend], months };
  });
}

export function markLoanInstallmentPaid(
  loanId: string,
  installment: LoanInstallment,
  options: { now: Date; spendId: string; at: string }
) {
  if (installment.paid) return;
  const todayKey = moneyDateKey(options.now);
  const state = moneyStore.get();
  const loan = state.loans.find((l) => l.id === loanId);
  if (!loan) return;

  moneyStore.update((s) => ({
    ...s,
    loans: s.loans.map((l) =>
      l.id === loanId
        ? {
          ...l,
          balance: Math.max(0, l.balance - installment.principal),
          schedule: (l.schedule ?? []).map((x) =>
            x.id === installment.id ? { ...x, paid: true, paidDate: todayKey } : x
          ),
        }
        : l
    ),
  }));

  recordSpend({
    id: options.spendId,
    label: `${loan.name} repayment`,
    amount: installment.amount,
    cat: "home",
    at: options.at,
    date: todayKey,
    sourceRef: `loan:${loanId}:${installment.dueDate}`,
  });
}

export function recordQuickLoanPayment(
  loan: Loan,
  dueDateKey: string,
  paymentAmount: number,
  options: { now: Date; spendId: string; at: string }
) {
  if (paymentAmount <= 0) return;
  const todayKey = moneyDateKey(options.now);
  moneyStore.update((s) => ({
    ...s,
    loans: s.loans.map((l) =>
      l.id === loan.id ? { ...l, balance: Math.max(0, l.balance - paymentAmount) } : l
    ),
  }));
  recordSpend({
    id: options.spendId,
    label: `${loan.name} repayment`,
    amount: paymentAmount,
    cat: "home",
    at: options.at,
    date: todayKey,
    sourceRef: `loan:${loan.id}:${dueDateKey}`,
  });
}

export function recordQuickCardPayment(
  card: CreditCard,
  paymentAmount: number,
  options: { now: Date; txId: string }
) {
  if (paymentAmount <= 0 || card.balance <= 0) return;
  const applied = Math.min(card.balance, paymentAmount);
  const tx: CreditTransaction = {
    id: options.txId,
    type: "payment",
    amount: applied,
    date: moneyDateKey(options.now),
    note: "Scheduled card payment",
  };
  moneyStore.update((s) => ({
    ...s,
    creditCards: s.creditCards.map((c) =>
      c.id === card.id
        ? {
          ...c,
          balance: Math.max(0, c.balance - applied),
          transactions: [...(c.transactions ?? []), tx],
        }
        : c
    ),
  }));
}

export function spentToday(s: MoneyState, date = moneyDateKey()) {
  return s.spends.filter((x) => !x.date || x.date === date).reduce((n, x) => n + x.amount, 0);
}

/** Small summary for the Today page (now includes overdue items, loans & card payments). */
export function moneySummary(s: MoneyState, now = new Date()) {
  const spent = spentToday(s, moneyDateKey(now));
  const forecast = computeForecastSummary(s, now, "30d", "all");
  const next = forecast.unpaidItems[0] ?? null;
  const goal = s.jars.reduce((n, j) => n + j.goal, 0);
  const saved = s.jars.reduce((n, j) => n + Math.min(j.saved, j.goal), 0);
  return {
    spentToday: spent,
    nextBill: next ? { name: next.name, days: next.days, amount: next.amount } : null,
    savedPct: goal ? Math.round((saved / goal) * 100) : 0,
    upcoming30d: forecast.committedCashOutflow,
    overdueCount: forecast.overdueItems.length,
  };
}

/** This month's spending by category, based on logged receipts. */
export const MONTH_BASE: Record<Cat, number> = {
  food: 0,
  transport: 0,
  fun: 0,
  home: 0,
  health: 0,
  shopping: 0,
  education: 0,
};

export function monthByCat(s: MoneyState, month = monthKey()) {
  const out = { ...MONTH_BASE };
  s.spends
    .filter((x) => !x.date || x.date.slice(0, 7) === month)
    .filter((x) => !x.customCategory?.trim())
    .forEach((x) => (out[x.cat] += x.amount));
  return out;
}
