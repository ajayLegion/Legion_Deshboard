"use client";

import { useEffect, useState } from "react";
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { Cloud, LogOut } from "lucide-react";
import { firebaseAuth, firebaseDb, firebaseConfigured } from "./firebase";

const DATA_KEYS = ["planner_day_v2", "planner_calendar_v2", "planner_plans_v2", "planner_health_v2", "planner_money_v2", "planner_family_v2", "planner_journal_v2", "planner_review_v2", "planner_library_v2"];
const path = (uid: string) => doc(firebaseDb!, "users", uid, "planner", "data");

export default function FirebaseAccess() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!firebaseAuth) { queueMicrotask(() => setReady(true)); return; }
    return onAuthStateChanged(firebaseAuth, (value) => { setUser(value); setReady(true); });
  }, []);
  useEffect(() => {
    if (!user || !firebaseDb) return;
    let applyingCloud = false;
    let first = true;
    const ref = path(user.uid);
    const stop = onSnapshot(ref, async (snapshot) => {
      if (applyingCloud) return;
      if (!first) { first = false; return; }
      first = false;
      if (snapshot.exists() && snapshot.data().stores) {
        if (sessionStorage.getItem(`planner-cloud-loaded-${user.uid}`) === "1") return;
        applyingCloud = true;
        const stores = snapshot.data().stores as Record<string, string>;
        for (const key of DATA_KEYS) if (stores[key]) localStorage.setItem(key, stores[key]);
        sessionStorage.setItem(`planner-cloud-loaded-${user.uid}`, "1");
        window.location.reload();
        return;
      }
      const stores: Record<string, string> = {};
      for (const key of DATA_KEYS) { const value = localStorage.getItem(key); if (value) stores[key] = value; }
      await setDoc(ref, { stores, updatedAt: Date.now() }, { merge: true });
    }, (reason) => setError(reason.message));
    let timer: number | undefined;
    const save = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const stores: Record<string, string> = {};
        for (const key of DATA_KEYS) { const value = localStorage.getItem(key); if (value) stores[key] = value; }
        void setDoc(ref, { stores, updatedAt: Date.now() }, { merge: true }).catch((reason: Error) => setError(reason.message));
      }, 700);
    };
    window.addEventListener("planner-local-change", save);
    return () => { stop(); window.removeEventListener("planner-local-change", save); if (timer) window.clearTimeout(timer); };
  }, [user]);
  if (!firebaseConfigured) return <div className="fixed bottom-4 right-4 z-50 rounded-2xl border bg-white px-4 py-3 text-xs shadow-lg">Add Firebase values to <code>.env.local</code></div>;
  if (!ready) return null;
  if (user) return <button title={`Signed in as ${user.email ?? user.uid}`} onClick={() => firebaseAuth && signOut(firebaseAuth)} className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 rounded-full border bg-white px-3 py-2 text-xs shadow-lg"><Cloud size={15} /> Synced <LogOut size={13} /></button>;
  const submit = async (create: boolean) => {
    if (!firebaseAuth) return;
    setBusy(true); setError("");
    try { if (create) await createUserWithEmailAndPassword(firebaseAuth, email, password); else await signInWithEmailAndPassword(firebaseAuth, email, password); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Sign-in failed"); }
    finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/40 p-4"><section className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"><Cloud className="mb-3 text-sky-600" /><h1 className="text-2xl font-semibold">Welcome Legion</h1><p className="mt-1 text-sm text-slate-500">No other users allowed</p><form onSubmit={(e) => { e.preventDefault(); void submit(false); }} className="mt-5 space-y-3"><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full rounded-xl border p-3 text-sm" /><input required minLength={6} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full rounded-xl border p-3 text-sm" /><button disabled={busy} className="w-full rounded-xl bg-sky-600 p-3 text-sm font-semibold text-white">Sign in</button></form></section></div>;
}
// {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}