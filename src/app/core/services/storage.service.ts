import { Injectable } from '@angular/core';
import { LEGACY_STORAGE_KEY, STORAGE_KEY, parseStoredData, type StoredData } from '../quiz-logic';

/** Keeps unreadable data intact and migrates the legacy format only after validation. */
@Injectable({providedIn: 'root'})
export class StorageService {
  private writable = true;

  load(): StoredData {
    try {
      const current = localStorage.getItem(STORAGE_KEY);
      if (current !== null) return parseStoredData(current);
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      const data = parseStoredData(legacy);
      if (legacy !== null) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return data;
    } catch (error) {
      this.writable = false;
      throw error;
    }
  }

  save(data: StoredData): void {
    if (!this.writable) throw new Error('storageReadError');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
}
