"use client";

import { useEffect, useState } from "react";
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, type User } from "firebase/auth";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { firebaseAuth, firebaseDb, firebaseConfigured } from "./firebase";
import { setFirebaseSyncStatus, useFirebaseSyncEnabled } from "./firebaseSyncStatus";

const DATA_KEYS = ["planner_day_v2", "planner_calendar_v2", "planner_class_attendance_v1", "planner_plans_v2", "planner_health_v2", "planner_money_v2", "planner_family_v2", "planner_journal_v2", "planner_review_v2", "planner_library_v2", "dl-calendar-tasks-v1"];
const LOCAL_PENDING_KEY = "planner_firebase_local_pending";
const path = (uid: string) => doc(firebaseDb!, "users", uid, "planner", "data");
const readLocalStores = () => {
  const stores: Record<string, string> = {};
  for (const key of DATA_KEYS) {
    const value = localStorage.getItem(key);
    if (value !== null) stores[key] = value;
  }
  return stores;
};
const storesMatch = (a: Record<string, string>, b: Record<string, string>) =>
  DATA_KEYS.every((key) => (a[key] ?? null) === (b[key] ?? null));

export default function FirebaseAccess() {
  const syncEnabled = useFirebaseSyncEnabled();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!firebaseAuth) { queueMicrotask(() => setReady(true)); return; }
    return onAuthStateChanged(firebaseAuth, (value) => { setUser(value); setReady(true); });
  }, []);
  useEffect(() => {
    if (!syncEnabled) {
      setFirebaseSyncStatus("disconnected", "Using local storage on this device.");
      return;
    }
    if (!user || !firebaseDb) return;
    let dirty = false;
    let editVersion = 0;
    const ref = path(user.uid);
    const reloadKey = `planner-cloud-hydrated:${user.uid}`;
    const stop = onSnapshot(ref, async (snapshot) => {
      if (dirty) return;
      setFirebaseSyncStatus("syncing");
      const localStores = readLocalStores();
      if (localStorage.getItem(LOCAL_PENDING_KEY) === "1") {
        try {
          await setDoc(ref, { stores: localStores, updatedAt: Date.now() });
          localStorage.removeItem(LOCAL_PENDING_KEY);
          setFirebaseSyncStatus("synced");
        } catch (reason) {
          setFirebaseSyncStatus("error", reason instanceof Error ? reason.message : "Could not save local planner data.");
        }
        return;
      }
      const cloudStores = snapshot.exists() && snapshot.data().stores && typeof snapshot.data().stores === "object"
        ? snapshot.data().stores as Record<string, string>
        : {};
      if (Object.keys(cloudStores).length === 0) {
        if (Object.keys(localStores).length > 0) {
          setFirebaseSyncStatus("syncing");
          try {
            await setDoc(ref, { stores: localStores, updatedAt: Date.now() });
            setFirebaseSyncStatus("synced");
          } catch (reason) {
            setFirebaseSyncStatus("error", reason instanceof Error ? reason.message : "Could not save planner data.");
          }
        } else {
          setFirebaseSyncStatus("synced");
        }
        return;
      }
      if (storesMatch(localStores, cloudStores)) {
        sessionStorage.removeItem(reloadKey);
        setFirebaseSyncStatus("synced");
        return;
      }
      for (const key of DATA_KEYS) {
        if (cloudStores[key] !== undefined) localStorage.setItem(key, cloudStores[key]);
        else localStorage.removeItem(key);
      }
      setFirebaseSyncStatus("syncing");
      // Stores cache their localStorage values in module state. Reload once so
      // they hydrate from the cloud copy, but avoid a reload loop if a startup
      // write races with the first Firestore snapshot.
      if (sessionStorage.getItem(reloadKey) !== "1") {
        sessionStorage.setItem(reloadKey, "1");
        window.location.reload();
      }
    }, (reason) => {
      setFirebaseSyncStatus("error", reason.message);
    });
    let timer: number | undefined;
    const save = () => {
      dirty = true;
      editVersion += 1;
      const version = editVersion;
      setFirebaseSyncStatus("syncing");
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const stores = readLocalStores();
        void setDoc(ref, { stores, updatedAt: Date.now() }).then(() => {
          if (version === editVersion) {
            dirty = false;
            setFirebaseSyncStatus("synced");
          }
        }).catch((reason: Error) => {
          if (version === editVersion) {
            setFirebaseSyncStatus("error", reason.message);
          }
        });
      }, 700);
    };
    window.addEventListener("planner-local-change", save);
    return () => { stop(); window.removeEventListener("planner-local-change", save); if (timer) window.clearTimeout(timer); };
  }, [user, syncEnabled]);
  if (!firebaseConfigured) return <div className="fixed bottom-4 right-4 z-50 rounded-2xl border bg-white px-4 py-3 text-xs shadow-lg">Add Firebase values to <code>.env.local</code></div>;
  if (!ready) return null;
  if (user) return null;
  const submit = async (create: boolean) => {
    if (!firebaseAuth) return;
    setBusy(true); setError("");
    try { if (create) await createUserWithEmailAndPassword(firebaseAuth, email, password); else await signInWithEmailAndPassword(firebaseAuth, email, password); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Sign-in failed"); }
    finally { setBusy(false); }
  };
  return (
    <main className="relative isolate flex min-h-svh items-center overflow-hidden bg-black px-5 py-10 text-white sm:px-8">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 hidden bg-cover bg-center  md:block" style={{ backgroundImage: "url('/login-assets/login-desktop.svg')" }} />
        <div className="absolute inset-0 bg-cover bg-center  md:hidden" style={{ backgroundImage: "url('/login-assets/login-mobile.svg')" }} />
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/55 to-black/80" />
      </div>

      <div className="mx-auto grid w-full max-w-5xl items-center gap-12 lg:grid-cols-[1fr_440px] lg:gap-20">

        {/* Left section */}
        <div className="hidden max-w-lg lg:block">
          <div role="img" aria-label="Legion logo" className="mb-8 h-[180px] w-[410px] bg-contain bg-left bg-no-repeat" style={{ backgroundImage: "url('/login-assets/legion-logo.png')" }} />

       

        

         
        </div>

        {/* Login card */}
        <section
          aria-labelledby="login-title"
          className="mx-auto w-full max-w-md rounded-3xl border border-white/10 bg-[#111111] p-6 shadow-2xl shadow-white/[0.02] sm:p-9"
        >
          <div className="mb-8 lg:hidden">
            <div role="img" aria-label="Legion logo" className="mb-5 h-[68px] w-[160px] bg-contain bg-left bg-no-repeat" style={{ backgroundImage: "url('/login-assets/legion-logo.png')" }} />

            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
              <Sparkles size={13} />
              Private workspace
            </p>
          </div>

          <div className="mb-7">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-white/70">
              <ShieldCheck size={14} />
              Protected access
            </div>

            <h2 id="login-title" className="text-2xl font-semibold tracking-tight text-white">
              Welcome back, Legion
            </h2>

          
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(false);
            }}
            className="space-y-5"
          >
            <div>
              <label htmlFor="planner-email" className="mb-2 block text-xs font-medium text-white/70">
                legion ID
              </label>

              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black px-3.5 transition focus-within:border-white/50 focus-within:ring-4 focus-within:ring-white/[0.05]">
                <Mail size={17} className="shrink-0 text-white/35" />

                <input
                  id="planner-email"
                  required
                  autoComplete="username"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter legion ID"
                  className="min-w-0 w-full bg-transparent py-3.5 text-sm text-white outline-none placeholder:text-white/25"
                />
              </div>
            </div>

            <div>
              <label htmlFor="planner-password" className="mb-2 block text-xs font-medium text-white/70">
                Password
              </label>

              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black px-3.5 transition focus-within:border-white/50 focus-within:ring-4 focus-within:ring-white/[0.05]">
                <Lock size={17} className="shrink-0 text-white/35" />

                <input
                  id="planner-password"
                  required
                  minLength={6}
                  autoComplete="current-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your Keyword"
                  className="min-w-0 w-full bg-transparent py-3.5 text-sm text-white outline-none placeholder:text-white/25"
                />

                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((shown) => !shown)}
                  className="rounded-md p-1 text-white/40 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-white/20 bg-white/[0.05] px-3.5 py-3 text-sm leading-5 text-white/80"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="group flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-black transition hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-50"
            >
              {busy ? "Signing in…" : "Sign in"}
              {!busy && (
                <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />
              )}
            </button>
          </form>

          <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-5 text-[11px] text-white/35">
            <span className="flex items-center gap-1.5">
              <Lock size={12} />
              Authorized account only
            </span>
            <span>LEGION · 2026</span>
          </div>
        </section>
      </div>
    </main>
  );
}
