import type { CheckinResult } from './types';

export interface CachedCheckinTicket extends CheckinResult {
  id: string;
  reservation_id: string;
  code: string;
  status: 'valid' | 'revoked';
}

export type CheckinQueueItem =
  | { id: string; kind: 'checkin'; ticketId: string; code: string; createdAt: string; synced?: boolean }
  | { id: string; kind: 'undo'; ticketId: string; createdAt: string };

const DB_NAME = 'jci-admin-checkin';
const DB_VERSION = 1;
const TICKETS = 'tickets';
const QUEUE = 'queue';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TICKETS)) db.createObjectStore(TICKETS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(QUEUE)) db.createObjectStore(QUEUE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open offline check-in storage.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Offline check-in storage failed.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Offline check-in storage failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Offline check-in storage was interrupted.'));
  });
}

function id(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function readCachedRoster(): Promise<CachedCheckinTicket[]> {
  const db = await openDb();
  try {
    return await requestResult(db.transaction(TICKETS, 'readonly').objectStore(TICKETS).getAll()) as CachedCheckinTicket[];
  } finally {
    db.close();
  }
}

export async function replaceCachedRoster(rows: CachedCheckinTicket[]): Promise<void> {
  const db = await openDb();
  try {
    const transaction = db.transaction(TICKETS, 'readwrite');
    const store = transaction.objectStore(TICKETS);
    store.clear();
    rows.forEach((row) => store.put(row));
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function saveCachedTicket(row: CachedCheckinTicket): Promise<void> {
  const db = await openDb();
  try {
    const transaction = db.transaction(TICKETS, 'readwrite');
    transaction.objectStore(TICKETS).put(row);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function readCheckinQueue(): Promise<CheckinQueueItem[]> {
  const db = await openDb();
  try {
    const rows = await requestResult(db.transaction(QUEUE, 'readonly').objectStore(QUEUE).getAll()) as CheckinQueueItem[];
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } finally {
    db.close();
  }
}

export async function queueCheckin(ticket: CachedCheckinTicket, at: string): Promise<CheckinQueueItem> {
  const db = await openDb();
  const item: CheckinQueueItem = { id: id(), kind: 'checkin', ticketId: ticket.id, code: ticket.code, createdAt: at };
  try {
    const transaction = db.transaction([TICKETS, QUEUE], 'readwrite');
    transaction.objectStore(TICKETS).put(ticket);
    transaction.objectStore(QUEUE).add(item);
    await transactionDone(transaction);
    return item;
  } finally {
    db.close();
  }
}

export async function queueUndo(ticket: CachedCheckinTicket, at: string): Promise<CheckinQueueItem> {
  const db = await openDb();
  const item: CheckinQueueItem = { id: id(), kind: 'undo', ticketId: ticket.id, createdAt: at };
  try {
    const transaction = db.transaction([TICKETS, QUEUE], 'readwrite');
    transaction.objectStore(TICKETS).put(ticket);
    transaction.objectStore(QUEUE).add(item);
    await transactionDone(transaction);
    return item;
  } finally {
    db.close();
  }
}

export async function updateQueuedItem(item: CheckinQueueItem): Promise<void> {
  const db = await openDb();
  try {
    const transaction = db.transaction(QUEUE, 'readwrite');
    transaction.objectStore(QUEUE).put(item);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

export async function removeQueuedItem(itemId: string): Promise<void> {
  const db = await openDb();
  try {
    const transaction = db.transaction(QUEUE, 'readwrite');
    transaction.objectStore(QUEUE).delete(itemId);
    await transactionDone(transaction);
  } finally {
    db.close();
  }
}

