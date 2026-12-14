import { Injectable } from '@angular/core';
import { LEGACY_STORAGE_KEY, STORAGE_KEY, parseStoredData, type StoredData } from '../quiz-logic';

/** Keeps unreadable data intact and migrates the legacy format only after validation. */
@Injectable({providedIn: 'root'})
export class StorageService {
  private readonly blocked = new Set<string>();

  load(account?: string): StoredData {
    const key = account ? STORAGE_KEY + "." + account : STORAGE_KEY;
    try {
      const current = localStorage.getItem(key);
      if (current !== null || account) return parseStoredData(current);
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      const data = parseStoredData(legacy);
      if (legacy !== null) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return data;
    } catch (error) {
      this.blocked.add(key);
      throw error;
    }
  }

  save(account: string, data: StoredData): void {
    const key = STORAGE_KEY + "." + account;
    if (this.blocked.has(key)) throw new Error('storageReadError');
    localStorage.setItem(key, JSON.stringify(data));
  }
}
