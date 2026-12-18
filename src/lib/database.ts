import type { SavedExperiment } from '../types/chemistry';
import { isSavedExperiment } from './savedExperiments';

const DATABASE_NAME = 'lumen-virtual-science-lab';
const DATABASE_VERSION = 1;
const STORE_NAME = 'saved-experiments';

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction was aborted.'));
  });
}

export async function openLumenDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') throw new Error('IndexedDB is unavailable in this browser.');
  const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    const database = request.result;
    if (!database.objectStoreNames.contains(STORE_NAME)) {
      const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
      store.createIndex('createdAt', 'createdAt');
    }
  };
  const database = await requestResult(request);
  database.onversionchange = () => database.close();
  return database;
}

export async function listSavedExperiments(): Promise<SavedExperiment[]> {
  const database = await openLumenDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const records = await requestResult(transaction.objectStore(STORE_NAME).getAll()) as unknown[];
    await transactionDone(transaction);
    return records.filter(isSavedExperiment);
  } finally { database.close(); }
}

/** Atomically replace the small (maximum 20-record) local snapshot. */
export async function replaceSavedExperiments(records: SavedExperiment[]): Promise<void> {
  if (!records.every(isSavedExperiment)) throw new Error('Refusing to store an invalid experiment record.');
  const database = await openLumenDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.clear();
    for (const saved of records.slice(0, 20)) store.put(saved);
    await transactionDone(transaction);
  } finally { database.close(); }
}
