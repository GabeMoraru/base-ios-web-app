/* A growing collection of records: each one is saved, synced and compared on its own, so two devices (or a scheduled
   task) adding different records never overwrite each other. For one value that changes as a whole (settings, a
   draft), use kit/persisted.svelte.ts.
   On the device: one saved map under `<slug>.<name>.v<version>`, read at launch before any backend loads. In the
   account: one Firestore document per record under `collectionPath` = {updatedAt, j: JSON} (the shape persisted()
   documents have); between two copies of a record the newer wins (kit/backend/cloud.svelte.ts). Nothing is ever
   removed: an app that deletes marks its record as deleted, so the delete reaches the other devices.
   `normalize` turns a saved record (an older shape, another writer's, garbage) into a valid one, or null to leave it
   out of the app; the account's copy stays as it is.
   shortcut: the whole map is one localStorage entry (about 5 MB, some thousands of text records), move to IndexedDB
   when an app nears that; photos never belong here. */
import {loadSaved, save, storageKey} from './storage.ts';

/** what the sync needs from anything it keeps in step with a Firestore collection */
export interface SyncedCollection {
  keys(): Iterable<string>;
  /** updatedAt 0: never changed on this device */
  read(key: string): {updatedAt: number; value: unknown};
  /** another copy arrived (the account's); applied only when newer */
  applyIfNewer(key: string, updatedAt: number, value: unknown): void;
  /** called with a record's key after each local change; returns the stop */
  onChange(listener: (key: string) => void): () => void;
}
/** every collection of the app, for the sync */
export const syncedCollections: {path: string; collection: SyncedCollection}[] = [];

export interface SyncedRecords<Value> {
  readonly all: Value[];
  get(id: string): Value | undefined;
  /** adds or replaces a record */
  put(id: string, value: Value): void;
}

interface SavedRecord<Value> {
  updatedAt: number;
  value: Value;
}

export function syncedRecords<Value>(
  name: string,
  version: number,
  collectionPath: string,
  normalize: (saved: unknown) => Value | null,
): SyncedRecords<Value> {
  const key = storageKey(name, version);
  if (syncedCollections.some(({path}) => path === collectionPath))
    throw new Error('syncedRecords("' + collectionPath + '") is declared twice');
  // a plain map and one counter: a record is replaced whole, and thousands of proxies would slow a phone down
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- `changes` is what readers follow
  const records = new Map<string, SavedRecord<Value>>();
  let changes = $state(0);
  for (const [id, saved] of Object.entries(loadSaved<Record<string, Partial<SavedRecord<unknown>>>>(key) ?? {})) {
    const value = normalize(saved?.value ?? null);
    if (value !== null) records.set(id, {updatedAt: typeof saved.updatedAt === 'number' ? saved.updatedAt : 0, value});
  }
  const all = $derived.by(() => {
    void changes;
    return [...records.values()].map((record) => record.value);
  });

  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- listeners, never rendered
  const listeners = new Set<(id: string) => void>();
  let saveQueued = false;
  function store(id: string, record: SavedRecord<Value>) {
    records.set(id, record);
    changes++;
    // one save for a whole snapshot of records, before the browser does anything else
    if (saveQueued) return;
    saveQueued = true;
    queueMicrotask(() => {
      saveQueued = false;
      save(key, Object.fromEntries(records));
    });
  }
  syncedCollections.push({
    path: collectionPath,
    collection: {
      keys: () => records.keys(),
      read: (id) => records.get(id) ?? {updatedAt: 0, value: null},
      applyIfNewer(id, updatedAt, remoteValue) {
        if (updatedAt <= (records.get(id)?.updatedAt ?? 0)) return;
        const value = normalize(remoteValue);
        if (value !== null) store(id, {updatedAt, value});
      },
      onChange(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  });
  return {
    get all() {
      return all;
    },
    get(id) {
      void changes;
      return records.get(id)?.value;
    },
    put(id, value) {
      // after the copy it replaces, even when that copy came stamped by a phone whose clock runs ahead
      store(id, {updatedAt: Math.max(Date.now(), (records.get(id)?.updatedAt ?? 0) + 1), value});
      for (const listener of listeners) listener(id);
    },
  };
}
