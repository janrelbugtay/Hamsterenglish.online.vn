// ============================================================================
// PERSISTENT FIGHTER VOICE CLIP STORE (IndexedDB + Decoded AudioBuffer Cache)
// Stores custom uploaded (MP3/WAV/OGG/M4A) or mic-recorded voice shouts per fighter & event.
// ============================================================================

export type FighterVoiceEvent = 'super' | 'rage' | 'victory';

export interface StoredFighterVoiceMeta {
  key: string; // `${fighterId}:${event}`
  fighterId: string;
  event: FighterVoiceEvent;
  fileName: string;
  mimeType: string;
  updatedAt: number;
}

interface StoredFighterVoiceRecord extends StoredFighterVoiceMeta {
  data: ArrayBuffer;
}

const DB_NAME = 'hamster-combat-fighter-voices-v1';
const STORE_NAME = 'voice_clips';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryArrayBufferCache = new Map<string, ArrayBuffer>();
const memoryMetaCache = new Map<string, StoredFighterVoiceMeta>();
const decodedBufferCache = new Map<string, AudioBuffer>();
let hydratedFromIdb = false;
let hydratePromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function makeVoiceClipKey(fighterId: string, event: FighterVoiceEvent): string {
  return `${fighterId}:${event}`;
}

export function subscribeFighterVoiceStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyStoreListeners(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

function openVoiceDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function hydrateFighterVoiceStore(): Promise<void> {
  if (hydratedFromIdb) return;
  if (hydratePromise) return hydratePromise;

  hydratePromise = (async () => {
    const db = await openVoiceDb();
    if (!db) {
      hydratedFromIdb = true;
      return;
    }

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = (req.result || []) as StoredFighterVoiceRecord[];
          rows.forEach((row) => {
            if (row?.key && row.data) {
              memoryArrayBufferCache.set(row.key, row.data);
              memoryMetaCache.set(row.key, {
                key: row.key,
                fighterId: row.fighterId,
                event: row.event,
                fileName: row.fileName,
                mimeType: row.mimeType,
                updatedAt: row.updatedAt,
              });
            }
          });
          hydratedFromIdb = true;
          notifyStoreListeners();
          resolve();
        };
        req.onerror = () => {
          hydratedFromIdb = true;
          resolve();
        };
      } catch {
        hydratedFromIdb = true;
        resolve();
      }
    });
  })();

  return hydratePromise;
}

export async function saveCustomFighterVoiceClip(
  fighterId: string,
  event: FighterVoiceEvent,
  blob: Blob,
  fileName: string
): Promise<StoredFighterVoiceMeta> {
  const key = makeVoiceClipKey(fighterId, event);
  const arrayBuffer = await blob.arrayBuffer();
  const record: StoredFighterVoiceRecord = {
    key,
    fighterId,
    event,
    fileName: fileName || `${fighterId}-${event}.audio`,
    mimeType: blob.type || 'audio/mpeg',
    updatedAt: Date.now(),
    data: arrayBuffer,
  };

  memoryArrayBufferCache.set(key, arrayBuffer);
  decodedBufferCache.delete(key);
  const meta: StoredFighterVoiceMeta = {
    key: record.key,
    fighterId: record.fighterId,
    event: record.event,
    fileName: record.fileName,
    mimeType: record.mimeType,
    updatedAt: record.updatedAt,
  };
  memoryMetaCache.set(key, meta);

  const db = await openVoiceDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  notifyStoreListeners();
  return meta;
}

export async function deleteCustomFighterVoiceClip(
  fighterId: string,
  event: FighterVoiceEvent
): Promise<void> {
  const key = makeVoiceClipKey(fighterId, event);
  memoryArrayBufferCache.delete(key);
  memoryMetaCache.delete(key);
  decodedBufferCache.delete(key);

  const db = await openVoiceDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  notifyStoreListeners();
}

export function getCustomFighterVoiceMeta(
  fighterId: string,
  event: FighterVoiceEvent
): StoredFighterVoiceMeta | null {
  return memoryMetaCache.get(makeVoiceClipKey(fighterId, event)) || null;
}

export function getAllCustomFighterVoiceMetas(): StoredFighterVoiceMeta[] {
  return Array.from(memoryMetaCache.values());
}

export function hasCustomFighterVoiceClip(
  fighterId: string,
  event: FighterVoiceEvent
): boolean {
  return memoryArrayBufferCache.has(makeVoiceClipKey(fighterId, event));
}

export async function getDecodedCustomFighterVoiceBuffer(
  ctx: AudioContext,
  fighterId: string,
  event: FighterVoiceEvent
): Promise<AudioBuffer | null> {
  const key = makeVoiceClipKey(fighterId, event);
  const existing = decodedBufferCache.get(key);
  if (existing) return existing;

  if (!hydratedFromIdb) {
    await hydrateFighterVoiceStore();
  }

  const raw = memoryArrayBufferCache.get(key);
  if (!raw) return null;

  try {
    // Clone ArrayBuffer because decodeAudioData detaches its input buffer
    const copy = raw.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    decodedBufferCache.set(key, decoded);
    return decoded;
  } catch (err) {
    console.warn(`Could not decode custom fighter voice clip (${key}):`, err);
    return null;
  }
}

export async function preloadFighterVoiceBuffers(
  ctx: AudioContext,
  fighterIds: string[]
): Promise<void> {
  await hydrateFighterVoiceStore();
  const events: FighterVoiceEvent[] = ['super', 'rage', 'victory'];
  const tasks: Promise<unknown>[] = [];
  fighterIds.forEach((fid) => {
    events.forEach((ev) => {
      if (memoryArrayBufferCache.has(makeVoiceClipKey(fid, ev))) {
        tasks.push(getDecodedCustomFighterVoiceBuffer(ctx, fid, ev));
      }
    });
  });
  await Promise.all(tasks);
}
