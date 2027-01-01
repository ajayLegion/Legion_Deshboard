"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Cloud, CloudOff, Database, Download, Pencil, Trash2, Upload, X } from "lucide-react";
import { clearDay, update as updateDay, type DayState } from "./store";
import { calendarStore } from "./data/calendar";
import { classAttendanceStore } from "./data/classAttendance";
import { familyStore } from "./data/family";
import { healthStore } from "./data/health";
import { journalStore } from "./data/journal";
import { moneyStore } from "./data/money";
import { plansStore } from "./data/plans";
import { reviewStore } from "./data/review";
import { ideasStore } from "./data/ideas";
import { setFirebaseSyncEnabled, useFirebaseSyncEnabled, useFirebaseSyncStatus } from "./firebaseSyncStatus";

const dataPages = [
  { key: "planner_day_v2", page: "Today", clear: clearDay, save: (value: unknown) => updateDay(() => value as DayState) },
  { key: "planner_calendar_v2", page: "Calendar", clear: calendarStore.clear, save: (value: unknown) => calendarStore.update(() => value as ReturnType<typeof calendarStore.get>) },
  { key: "planner_class_attendance_v1", page: "Class attendance", clear: classAttendanceStore.clear, save: (value: unknown) => classAttendanceStore.update(() => value as ReturnType<typeof classAttendanceStore.get>) },
  { key: "planner_plans_v2", page: "Plans", clear: plansStore.clear, save: (value: unknown) => plansStore.update(() => value as ReturnType<typeof plansStore.get>) },
  { key: "planner_health_v2", page: "Health", clear: healthStore.clear, save: (value: unknown) => healthStore.update(() => value as ReturnType<typeof healthStore.get>) },
  { key: "planner_money_v2", page: "Money", clear: moneyStore.clear, save: (value: unknown) => moneyStore.update(() => value as ReturnType<typeof moneyStore.get>) },
  { key: "planner_family_v2", page: "Family", clear: familyStore.clear, save: (value: unknown) => familyStore.update(() => value as ReturnType<typeof familyStore.get>) },
  { key: "planner_journal_v2", page: "Journal", clear: journalStore.clear, save: (value: unknown) => journalStore.update(() => value as ReturnType<typeof journalStore.get>) },
  { key: "planner_review_v2", page: "Weekly review", clear: reviewStore.clear, save: (value: unknown) => reviewStore.update(() => value as ReturnType<typeof reviewStore.get>) },
  { key: "planner_ideas_v1", page: "Ideas inbox", clear: ideasStore.clear, save: (value: unknown) => ideasStore.update(() => value as ReturnType<typeof ideasStore.get>) },
  { key: "planner_library_v2", page: "Library", clear: () => { localStorage.removeItem("planner_library_v2"); window.dispatchEvent(new Event("planner-local-change")); }, save: (value: unknown) => { localStorage.setItem("planner_library_v2", JSON.stringify(value)); window.dispatchEvent(new Event("planner-local-change")); } },
];

type SavedData = Record<string, string | null>;

export default function DataPage() {
  const sync = useFirebaseSyncStatus();
  const syncEnabled = useFirebaseSyncEnabled();
  const [saved, setSaved] = useState<SavedData>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editError, setEditError] = useState("");
  const [backupMessage, setBackupMessage] = useState("");
  const [backupError, setBackupError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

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
    if (editing === key) setEditing(null);
  };

  const startEditing = (key: string, raw: string) => {
    try {
      setDraft(JSON.stringify(JSON.parse(raw), null, 2));
    } catch {
      setDraft(raw);
    }
    setEditError("");
    setEditing(key);
  };

  const save = (key: string, apply: (value: unknown) => void) => {
    try {
      const value: unknown = JSON.parse(draft);
      if (value === null || typeof value !== "object" || Array.isArray(value)) {
        setEditError("Enter a JSON object to save this page’s data.");
        return;
      }
      apply(value);
      setSaved((current) => ({ ...current, [key]: localStorage.getItem(key) }));
      setEditing(null);
      setEditError("");
    } catch {
      setEditError("That JSON is not valid. Fix it and try again.");
    }
  };

  const exportData = () => {
    try {
      const data: Record<string, unknown> = {};
      for (const item of dataPages) {
        const raw = localStorage.getItem(item.key);
        if (raw !== null) data[item.key] = JSON.parse(raw);
      }
      const backup = { format: "legion-planner-backup", version: 1, exportedAt: new Date().toISOString(), data };
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `legion-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setBackupError("");
      setBackupMessage("Backup downloaded.");
    } catch {
      setBackupMessage("");
      setBackupError("Could not export data because a saved page contains invalid JSON.");
    }
  };

  const importData = async (file: File) => {
    setBackupError("");
    setBackupMessage("");
    try {
      const backup: unknown = JSON.parse(await file.text());
      if (!backup || typeof backup !== "object" || Array.isArray(backup)) throw new Error("Choose a valid planner backup file.");
      const data = (backup as { data?: unknown }).data;
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("This file does not contain planner data.");
      const entries = Object.entries(data as Record<string, unknown>);
      const knownKeys = new Set(dataPages.map((item) => item.key));
      if (entries.length === 0 || entries.some(([key, value]) => !knownKeys.has(key) || !value || typeof value !== "object" || Array.isArray(value))) {
        throw new Error("Backup data must contain page data objects from this planner.");
      }
      for (const [key, value] of entries) dataPages.find((item) => item.key === key)?.save(value);
      const next: SavedData = {};
      for (const item of dataPages) next[item.key] = localStorage.getItem(item.key);
      setSaved(next);
      setBackupMessage(`Imported ${entries.length} page${entries.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : "Could not import this backup.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <header className="dl-card flex flex-wrap items-center gap-4 p-5 sm:p-7">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--dl-primary-soft)] text-[var(--dl-primary)]"><Database className="h-6 w-6" /></span>
        <div>
          <p className="dl-eyebrow">Planner storage</p>
          <h1 className="dl-display mt-1 text-[32px] leading-none sm:text-[38px]">Page data</h1>
          <p className="mt-2 text-[13px] text-[var(--dl-ink-2)]">View the data saved by each page or remove that page’s saved data.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label="Choose planner backup file"
            onChange={(event) => { const file = event.target.files?.[0]; if (file) void importData(file); }}
          />
          <button type="button" onClick={() => fileInput.current?.click()} className="dl-btn dl-btn-ghost h-10 px-3 text-xs"><Upload className="h-3.5 w-3.5" /> Import</button>
          <button type="button" onClick={exportData} className="dl-btn dl-btn-primary h-10 px-3 text-xs"><Download className="h-3.5 w-3.5" /> Export</button>
        </div>
      </header>

      {(backupMessage || backupError) && <p role={backupError ? "alert" : "status"} className={`px-1 text-xs font-medium ${backupError ? "text-rose-600" : "text-emerald-700"}`}>{backupError || backupMessage}</p>}

      <section className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${sync.state === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-[var(--dl-line)] bg-[var(--dl-surface)] text-[var(--dl-ink-2)]"}`} aria-label="Firebase connection">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--dl-surface-2)] text-[var(--dl-ink-2)]">{syncEnabled ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--dl-ink)]">Firebase cloud sync</p>
          <p role="status" aria-live="polite" className="mt-0.5 break-words text-xs">{sync.state === "error" ? `Sync failed: ${sync.message}` : sync.state === "syncing" ? "Syncing planner data…" : sync.state === "disconnected" ? "Disconnected. Planner data is being saved on this device." : "Connected. Planner data is synced."}</p>
        </div>
        <button type="button" onClick={() => setFirebaseSyncEnabled(!syncEnabled)} className={`dl-btn h-10 px-3 text-xs ${syncEnabled ? "dl-btn-ghost" : "dl-btn-primary"}`}>
          {syncEnabled ? <><CloudOff className="h-3.5 w-3.5" /> Disconnect</> : <><Cloud className="h-3.5 w-3.5" /> Connect</>}
        </button>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {dataPages.map(({ key, page, clear, save: saveData }) => {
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
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={!raw}
                    onClick={() => raw && startEditing(key, raw)}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold text-[var(--dl-ink-2)] transition-colors hover:bg-[var(--dl-surface-2)] disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={`Edit ${page} saved data`}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    disabled={!raw}
                    onClick={() => remove(key, clear)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={`Remove ${page} saved data`}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </div>
              {editing === key ? (
                <div className="mt-4">
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    spellCheck={false}
                    aria-label={`Edit ${page} JSON data`}
                    className="dl-input min-h-64 w-full resize-y font-mono text-[11px] leading-relaxed"
                  />
                  {editError && <p role="alert" className="mt-2 text-xs font-medium text-rose-600">{editError}</p>}
                  <div className="mt-3 flex justify-end gap-2">
                    <button type="button" onClick={() => { setEditing(null); setEditError(""); }} className="dl-btn dl-btn-ghost h-9 px-3 text-xs"><X className="h-3.5 w-3.5" /> Cancel</button>
                    <button type="button" onClick={() => save(key, saveData)} className="dl-btn dl-btn-primary h-9 px-3 text-xs"><Check className="h-3.5 w-3.5" /> Save changes</button>
                  </div>
                </div>
              ) : formatted ? (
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
