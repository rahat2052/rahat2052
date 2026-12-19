/**
 * Local persistence for saved experiments and preferences.
 *
 * Uses IndexedDB when available (structured data, larger quota), with an
 * in-memory fallback so the app keeps working in private-mode browsers
 * or non-browser test environments. No data ever leaves the device in
 * this release (no backend configured).
 */
import type { SavedExperiment } from "@/domain/types";

const DB_NAME = "uvslab";
const DB_VERSION = 1;
const STORE_SAVED = "saved-experiments";
const STORE_PREFS = "preferences";

export interface LabPreferences {
  locale: "en" | "bn";
  reducedMotion: boolean | null;
}

type StorageBackend = {
  getAll<T>(store: string): Promise<T[]>;
  get<T>(store: string, key: string): Promise<T | undefined>;
  put<T>(store: string, key: string, value: T): Promise<void>;
  delete(store: string, key: string): Promise<void>;
};

/* ---------------- in-memory fallback ---------------- */

function memoryBackend(): StorageBackend {
  const data = new Map<string, Map<string, unknown>>();
  const bucket = (store: string): Map<string, unknown> => {
    if (!data.has(store)) data.set(store, new Map());
    return data.get(store)!;
  };
  return {
    async getAll<T>(store: string): Promise<T[]> {
      return [...bucket(store).values()] as T[];
    },
    async get<T>(store: string, key: string): Promise<T | undefined> {
      return bucket(store).get(key) as T | undefined;
    },
    async put(store: string, key: string, value: unknown): Promise<void> {
      bucket(store).set(key, value);
    },
    async delete(store: string, key: string): Promise<void> {
      bucket(store).delete(key);
    },
  };
}

/* ---------------- IndexedDB backend ---------------- */

function idbBackend(): Promise<StorageBackend> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SAVED)) {
        db.createObjectStore(STORE_SAVED, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PREFS)) {
        db.createObjectStore(STORE_PREFS, { keyPath: "key" });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = (store: string, mode: IDBTransactionMode) =>
        db.transaction(store, mode).objectStore(store);

      resolve({
        async getAll<T>(store: string) {
          return new Promise<T[]>((res, rej) => {
            const r = tx(store, "readonly").getAll();
            r.onsuccess = () => res(r.result as T[]);
            r.onerror = () => rej(r.error);
          });
        },
        async get<T>(store: string, key: string) {
          return new Promise<T | undefined>((res, rej) => {
            const r = tx(store, "readonly").get(key);
            r.onsuccess = () => res(r.result as T | undefined);
            r.onerror = () => rej(r.error);
          });
        },
        async put(store: string, key: string, value: unknown) {
          return new Promise<void>((res, rej) => {
            // Both stores are created with a keyPath (in-line keys), so the
            // key MUST be derived from the value — passing it explicitly
            // throws DataError ("object store uses in-line keys…").
            // The `key` argument is validated against the value for safety.
            const keyPath = tx(store, "readonly").keyPath;
            const derived =
              typeof keyPath === "string"
                ? (value as Record<string, unknown>)?.[keyPath]
                : undefined;
            if (derived !== key) {
              rej(
                new Error(
                  `Storage key mismatch: value's keyPath (${String(keyPath)}) yields ${String(derived)}, expected "${key}"`,
                ),
              );
              return;
            }
            const r = tx(store, "readwrite").put(value);
            r.onsuccess = () => res();
            r.onerror = () => rej(r.error);
          });
        },
        async delete(store: string, key: string) {
          return new Promise<void>((res, rej) => {
            const r = tx(store, "readwrite").delete(key);
            r.onsuccess = () => res();
            r.onerror = () => rej(r.error);
          });
        },
      });
    };
    request.onerror = () => reject(request.error);
  });
}

let backendPromise: Promise<StorageBackend> | null = null;

function getBackend(): Promise<StorageBackend> {
  if (!backendPromise) {
    backendPromise =
      typeof indexedDB !== "undefined"
        ? idbBackend().catch(() => memoryBackend())
        : Promise.resolve(memoryBackend());
  }
  return backendPromise;
}

/* ---------------- public API ---------------- */

export async function listSavedExperiments(): Promise<SavedExperiment[]> {
  const b = await getBackend();
  const all = await b.getAll<SavedExperiment>(STORE_SAVED);
  return all.sort((a, b2) => b2.updatedAt.localeCompare(a.updatedAt));
}

export async function getSavedExperiment(id: string): Promise<SavedExperiment | undefined> {
  const b = await getBackend();
  return b.get<SavedExperiment>(STORE_SAVED, id);
}

export async function saveExperiment(exp: SavedExperiment): Promise<void> {
  const b = await getBackend();
  await b.put(STORE_SAVED, exp.id, exp);
}

export async function deleteSavedExperiment(id: string): Promise<void> {
  const b = await getBackend();
  await b.delete(STORE_SAVED, id);
}

export async function loadPreferences(): Promise<Partial<LabPreferences>> {
  try {
    const b = await getBackend();
    const row = await b.get<{ key: string; value: Partial<LabPreferences> }>(
      STORE_PREFS,
      "prefs",
    );
    return row?.value ?? {};
  } catch {
    return {};
  }
}

export async function persistPreferences(prefs: Partial<LabPreferences>): Promise<void> {
  try {
    const b = await getBackend();
    await b.put(STORE_PREFS, "prefs", { key: "prefs", value: prefs });
  } catch {
    // Preferences are non-critical; ignore persistence failures.
  }
}

/** Generate a stable id for a saved session. */
export function newId(prefix = "exp"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
