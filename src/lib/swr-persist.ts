"use client";

import type { Cache, State } from "swr";

/**
 * Keeps the last loaded pages (timetable, subjects, grades, exams, dorm, menu)
 * in the browser so a reopened app shows them at once and refreshes quietly.
 *
 * With "remember sign-in" the snapshot lives in localStorage; otherwise in
 * sessionStorage, which the browser drops with the tab. Sign-out, a new
 * sign-in and an expired session all wipe it (see clearPersistedPages).
 */
const STORAGE_KEY = "uniza:pages:v1";
const MAX_BYTES = 1_500_000;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Snapshot = { savedAt: number; entries: Array<[string, unknown]> };

function persistentChoice(): boolean {
  return document.cookie.split("; ").includes("uniza_persist=1");
}

function storages(): Storage[] {
  const result: Storage[] = [];
  try { result.push(window.localStorage); } catch { /* blocked */ }
  try { result.push(window.sessionStorage); } catch { /* blocked */ }
  return result;
}

function targetStorage(): Storage | null {
  try {
    return persistentChoice() ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function clearPersistedPages() {
  for (const storage of storages()) {
    try { storage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }
}

function readSnapshot(): Array<[string, unknown]> {
  if (document.cookie.split("; ").includes("uniza_demo=1")) return [];
  const storage = targetStorage();
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) || "null") as Snapshot | null;
    if (!parsed || !Array.isArray(parsed.entries) || Date.now() - parsed.savedAt > MAX_AGE_MS) return [];
    return parsed.entries;
  } catch {
    return [];
  }
}

function writeSnapshot(map: Map<string, State>) {
  if (document.cookie.split("; ").includes("uniza_demo=1")) return;
  if (document.cookie.split("; ").includes("uniza_reauth=1")) return;
  const storage = targetStorage();
  if (!storage) return;
  const entries: Array<[string, unknown]> = [];
  for (const [key, state] of map) {
    // SWR keeps internal bookkeeping under "$" keys; only real page data is kept.
    if (key.startsWith("$") || state?.data === undefined) continue;
    entries.push([key, state.data]);
  }
  try {
    const value = JSON.stringify({ savedAt: Date.now(), entries } satisfies Snapshot);
    if (value.length > MAX_BYTES) return;
    // Only one storage holds the snapshot at a time.
    clearPersistedPages();
    storage.setItem(STORAGE_KEY, value);
  } catch {
    // Quota or private mode: the app still works from memory.
  }
}

export function persistedPagesProvider(): Cache {
  const map = new Map<string, State>();
  if (typeof window === "undefined") return map;
  for (const [key, data] of readSnapshot()) map.set(key, { data } as State);

  const save = () => writeSnapshot(map);
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") save();
  });
  return map;
}
