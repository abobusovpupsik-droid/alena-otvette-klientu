/**
 * Сохранения: IndexedDB для состояния и «эха» прошлых забегов,
 * localStorage для настроек (их надо читать до старта, синхронно).
 */
import { store, type GameState, type Settings, defaultSettings } from './state';
import { Rng } from './rng';
import type { RunRecord } from '../narrative/types';

const DB_NAME = 'alena-swallow';
const DB_VER = 1;
const STORE_SAVE = 'save';
const STORE_RUNS = 'runs';
const LS_SETTINGS = 'alena.settings.v1';

let dbp: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no-idb'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SAVE)) db.createObjectStore(STORE_SAVE);
      if (!db.objectStoreNames.contains(STORE_RUNS)) db.createObjectStore(STORE_RUNS, { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function put(storeName: string, key: IDBValidKey | undefined, value: unknown): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(storeName, 'readwrite');
      const os = tx.objectStore(storeName);
      const r = key === undefined ? os.put(value) : os.put(value, key);
      r.onsuccess = () => res();
      r.onerror = () => rej(r.error);
    });
  } catch {
    /* приватный режим / нет IDB — играем без сохранений */
  }
}

async function get<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  try {
    const db = await openDb();
    return await new Promise<T | undefined>((res, rej) => {
      const tx = db.transaction(storeName, 'readonly');
      const r = tx.objectStore(storeName).get(key);
      r.onsuccess = () => res(r.result as T);
      r.onerror = () => rej(r.error);
    });
  } catch {
    return undefined;
  }
}

async function getAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise<T[]>((res, rej) => {
      const tx = db.transaction(storeName, 'readonly');
      const r = tx.objectStore(storeName).getAll();
      r.onsuccess = () => res(r.result as T[]);
      r.onerror = () => rej(r.error);
    });
  } catch {
    return [];
  }
}

// ───────────────────────────────────────── сериализация

interface SavedState extends Omit<GameState, 'rng' | 'flags' | 'rulesRead'> {
  flags: string[];
  rulesRead: string[];
  rngSeed: number;
}

function serialize(s: GameState): SavedState {
  const { rng, flags, rulesRead, ...rest } = s;
  void rng;
  return {
    ...rest,
    flags: Array.from(flags),
    rulesRead: Array.from(rulesRead),
    rngSeed: s.seed,
  };
}

function deserialize(d: SavedState): GameState {
  const { flags, rulesRead, rngSeed, ...rest } = d;
  return {
    ...(rest as Omit<GameState, 'rng' | 'flags' | 'rulesRead'>),
    rng: new Rng(rngSeed),
    flags: new Set(flags),
    rulesRead: new Set(rulesRead),
  } as GameState;
}

// ───────────────────────────────────────── публичный API

export async function saveGame(slot = 'auto'): Promise<void> {
  await put(STORE_SAVE, slot, serialize(store.s));
}

export async function loadGame(slot = 'auto'): Promise<boolean> {
  const d = await get<SavedState>(STORE_SAVE, slot);
  if (!d) return false;
  store.s = deserialize(d);
  return true;
}

export async function hasSave(slot = 'auto'): Promise<boolean> {
  return (await get<SavedState>(STORE_SAVE, slot)) !== undefined;
}

export async function clearSave(slot = 'auto'): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((res) => {
      const tx = db.transaction(STORE_SAVE, 'readwrite');
      const r = tx.objectStore(STORE_SAVE).delete(slot);
      r.onsuccess = () => res();
      r.onerror = () => res();
    });
  } catch {
    /* ignore */
  }
}

export async function recordRun(r: RunRecord): Promise<void> {
  await put(STORE_RUNS, undefined, { key: `${r.at}-${r.endingId}`, ...r });
}

export async function loadRuns(): Promise<RunRecord[]> {
  const rows = await getAll<RunRecord & { key: string }>(STORE_RUNS);
  return rows.sort((a, b) => b.at - a.at);
}

export async function wipeAll(): Promise<void> {
  try {
    const db = await openDb();
    for (const name of [STORE_SAVE, STORE_RUNS]) {
      await new Promise<void>((res) => {
        const tx = db.transaction(name, 'readwrite');
        const r = tx.objectStore(name).clear();
        r.onsuccess = () => res();
        r.onerror = () => res();
      });
    }
  } catch {
    /* ignore */
  }
  localStorage.removeItem(LS_SETTINGS);
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS);
    if (!raw) return defaultSettings();
    return { ...defaultSettings(), ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(LS_SETTINGS, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
