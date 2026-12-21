"use client";

import { createStore, del, set, values, type UseStore } from "idb-keyval";
import type { QueuedCapture, QueueStorage } from "./queue";

let store: UseStore | null = null;
const listeners = new Set<() => void>();

function db() {
  if (!store) store = createStore("second-brain", "capture-queue");
  return store;
}

function changed() {
  listeners.forEach((l) => l());
}

/** IndexedDB-backed queue storage. Notifies subscribers on every change. */
export const idbStorage: QueueStorage = {
  all: () => values<QueuedCapture>(db()),
  put: async (item) => {
    await set(item.clientId, item, db());
    changed();
  },
  remove: async (id) => {
    await del(id, db());
    changed();
  },
};

export function subscribeQueue(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function queueAvailable() {
  return typeof indexedDB !== "undefined";
}
