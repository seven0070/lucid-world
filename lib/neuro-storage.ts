'use client';

import {
  DEFAULT_PRIVACY_SETTINGS,
  type NeuroLedgerEntry,
  type PrivacySettings,
} from './neuro-ledger';

const IDB_NAME = 'lucid-neurovault-v1';
const IDB_VERSION = 1;
const STORE_NAME = 'vault_kv';
const FALLBACK_KEY = 'lucid-neurovault-fallback-v1';

export interface VaultStorageBundle {
  ledger: NeuroLedgerEntry[];
  lifeOs: unknown | null;
  privacy: PrivacySettings;
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallback(): VaultStorageBundle {
  if (typeof window === 'undefined') {
    return { ledger: [], lifeOs: null, privacy: { ...DEFAULT_PRIVACY_SETTINGS } };
  }
  try {
    const raw = window.localStorage.getItem(FALLBACK_KEY);
    if (!raw) return { ledger: [], lifeOs: null, privacy: { ...DEFAULT_PRIVACY_SETTINGS } };
    const parsed = JSON.parse(raw) as Partial<VaultStorageBundle>;
    return {
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
      lifeOs: parsed.lifeOs ?? null,
      privacy: parsed.privacy
        ? {
            localOnlyPrivacyShield: Boolean(parsed.privacy.localOnlyPrivacyShield),
            flaggedNames: Array.isArray(parsed.privacy.flaggedNames)
              ? parsed.privacy.flaggedNames
              : [],
          }
        : { ...DEFAULT_PRIVACY_SETTINGS },
    };
  } catch {
    return { ledger: [], lifeOs: null, privacy: { ...DEFAULT_PRIVACY_SETTINGS } };
  }
}

function writeFallback(bundle: VaultStorageBundle): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(bundle));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadVaultBundle(): Promise<VaultStorageBundle> {
  const db = await openVaultDb();
  if (!db) return readFallback();

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get('bundle');
      req.onsuccess = () => {
        db.close();
        const val = req.result as Partial<VaultStorageBundle> | undefined;
        if (!val || typeof val !== 'object') {
          resolve(readFallback());
          return;
        }
        resolve({
          ledger: Array.isArray(val.ledger) ? val.ledger : [],
          lifeOs: val.lifeOs ?? null,
          privacy: val.privacy
            ? {
                localOnlyPrivacyShield: Boolean(val.privacy.localOnlyPrivacyShield),
                flaggedNames: Array.isArray(val.privacy.flaggedNames)
                  ? val.privacy.flaggedNames
                  : [],
              }
            : { ...DEFAULT_PRIVACY_SETTINGS },
        });
      };
      req.onerror = () => {
        db.close();
        resolve(readFallback());
      };
    } catch {
      db.close();
      resolve(readFallback());
    }
  });
}

export async function saveVaultBundle(bundle: VaultStorageBundle): Promise<void> {
  writeFallback(bundle);
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(bundle, 'bundle');
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
