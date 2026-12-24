"use client";

import { useEffect, useState } from "react";
import { Database, Trash2 } from "lucide-react";
import { clearDay } from "./store";
import { calendarStore } from "./data/calendar";
import { familyStore } from "./data/family";
import { healthStore } from "./data/health";
import { journalStore } from "./data/journal";
import { moneyStore } from "./data/money";
import { plansStore } from "./data/plans";
import { reviewStore } from "./data/review";

const dataPages = [
  { key: "planner_day_v2", page: "Today", clear: clearDay },
  { key: "planner_calendar_v2", page: "Calendar", clear: calendarStore.clear },
  { key: "planner_plans_v2", page: "Plans", clear: plansStore.clear },
  { key: "planner_health_v2", page: "Health", clear: healthStore.clear },
  { key: "planner_money_v2", page: "Money", clear: moneyStore.clear },
  { key: "planner_family_v2", page: "Family", clear: familyStore.clear },
  { key: "planner_journal_v2", page: "Journal", clear: journalStore.clear },
  { key: "planner_review_v2", page: "Weekly review", clear: reviewStore.clear },
  { key: "planner_library_v2", page: "Library", clear: () => localStorage.removeItem("planner_library_v2") },
];

type SavedData = Record<string, string | null>;

export default function DataPage() {
  const [saved, setSaved] = useState<SavedData>({});

  useEffect(() => {
    const refresh = () => {
      const next: SavedData = {};
      for (const item of dataPages) next[item.key] = localStorage.getItem(item.key);
      setSaved(next);
    };
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  const remove = (key: string, clear: () => void) => {
    clear();
    setSaved((current) => ({ ...current, [key]: null }));
  };

  return (
    <div className="space-y-5 pb-8">
      <header className="dl-card flex items-center gap-4 p-5 sm:p-7">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary)]"><Database className="h-6 w-6" /></span>
        <div>
          <p className="dl-eyebrow">Planner storage</p>
          <h1 className="dl-display mt-1 text-[32px] leading-none sm:text-[38px]">Page data</h1>
          <p className="mt-2 text-[13px] text-[var(--dl-ink-2)]">View the data saved by each page or remove that page’s saved data.</p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        {dataPages.map(({ key, page, clear }) => {
          const raw = saved[key];
          let formatted = "";
          if (raw) {
            try {
              formatted = JSON.stringify(JSON.parse(raw), null, 2);
            } catch {
              formatted = raw;
            }
          }
          return (
            <section key={key} className="dl-card min-w-0 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="dl-display text-xl">{page}</h2>
                  <p className="mt-1 break-all text-[11px] text-[var(--dl-ink-3)]">{key}</p>
                </div>
                <button
                  type="button"
                  disabled={!raw}
                  onClick={() => remove(key, clear)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={`Remove ${page} saved data`}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              {formatted ? (
                <pre className="mt-4 max-h-80 overflow-auto rounded-xl bg-[var(--dl-surface-2)] p-3 text-[11px] leading-relaxed text-[var(--dl-ink-2)]">{formatted}</pre>
              ) : (
                <p className="mt-4 rounded-xl bg-[var(--dl-surface-2)] p-3 text-xs text-[var(--dl-ink-3)]">No saved data for this page.</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
