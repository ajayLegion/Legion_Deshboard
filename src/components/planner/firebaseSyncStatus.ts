"use client";

import { useSyncExternalStore } from "react";

export type FirebaseSyncState = "syncing" | "synced" | "error" | "disconnected";
export type FirebaseSyncStatus = { state: FirebaseSyncState; message: string };

let status: FirebaseSyncStatus = { state: "syncing", message: "Connecting to Firebase…" };
const listeners = new Set<() => void>();
const CONNECTION_KEY = "planner_firebase_sync_enabled";
const LOCAL_PENDING_KEY = "planner_firebase_local_pending";

function readEnabled() {
  return typeof window === "undefined" || localStorage.getItem(CONNECTION_KEY) !== "0";
}

let enabled = readEnabled();

export function setFirebaseSyncEnabled(value: boolean) {
  enabled = value;
  try {
    localStorage.setItem(CONNECTION_KEY, value ? "1" : "0");
    if (value) localStorage.setItem(LOCAL_PENDING_KEY, "1");
    window.dispatchEvent(new Event("planner-firebase-sync-change"));
  } catch { /* local state still applies for this visit */ }
  listeners.forEach((listener) => listener());
  if (!value) setFirebaseSyncStatus("disconnected", "Using local storage on this device.");
  else setFirebaseSyncStatus("syncing", "Connecting to Firebase…");
}

export function useFirebaseSyncEnabled() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => enabled,
    () => true,
  );
}

export function setFirebaseSyncStatus(state: FirebaseSyncState, message = "") {
  status = { state, message };
  listeners.forEach((listener) => listener());
}

export function useFirebaseSyncStatus() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
    () => status,
  );
}
