import type { Manifest, Outcome } from "./coverage";

export interface Progress {
  run: string;
  checked: number;
  matched: number;
  skipped: number;
}

export interface SavedCheck {
  manifest: Manifest;
  progress: Progress;
}

export function advance(current: Progress, result: Outcome): Progress {
  return {
    ...current,
    checked: current.checked + 1,
    matched: current.matched + Number(result === "matched"),
    skipped: current.skipped + Number(result === "skipped"),
  };
}

/** Separate immutable membership from counters so one result costs one small atomic write. */
export async function openCheckpoint(owner: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("abyss-response-checks-v1/" + owner, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("check");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export function loadCheckpoint(db: IDBDatabase): Promise<SavedCheck | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("check");
    const store = tx.objectStore("check");
    const manifest = store.get("manifest");
    const progress = store.get("progress");
    tx.oncomplete = () =>
      resolve(
        progress.result
          ? { manifest: manifest.result, progress: progress.result }
          : null,
      );
    tx.onabort = () => reject(tx.error);
  });
}

/** Compare and advance inside a single transaction, including run replacement and reset. */
export function saveCheckpoint(
  db: IDBDatabase,
  expected: Progress | null,
  next: Progress | null,
  manifest?: Manifest,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("check", "readwrite");
    const store = tx.objectStore("check");
    const request = store.get("progress");
    let conflict = false;
    request.onsuccess = () => {
      const current = request.result as Progress | undefined;
      if (current?.run !== expected?.run || current?.checked !== expected?.checked) {
        conflict = true;
        tx.abort();
        return;
      }
      if (!next) {
        store.clear();
        return;
      }
      if (manifest) store.put(manifest, "manifest");
      store.put(next, "progress");
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(
        conflict
          ? new Error("This check changed in another tab. Reload to continue.")
          : tx.error,
      );
  });
}
