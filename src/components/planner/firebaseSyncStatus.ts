"use client";

import { useSyncExternalStore } from "react";

export type FirebaseSyncState = "syncing" | "synced" | "error";
export type FirebaseSyncStatus = { state: FirebaseSyncState; message: string };

let status: FirebaseSyncStatus = { state: "syncing", message: "Connecting to Firebase…" };
const listeners = new Set<() => void>();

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
