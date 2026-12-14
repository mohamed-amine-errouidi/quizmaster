import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Langue, Texte } from '../../shared/models/quiz.model';
@Injectable({providedIn: 'root'})
export class I18nService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  readonly langue = signal<Langue>(this.savedLanguage());
  readonly failed = signal(false);
  private readonly dictionaries = signal<Record<Langue, Record<string, string>>>({fr: {}, en: {}, ar: {}});
  private savedLanguage(): Langue {
    try { const value = localStorage.getItem('quizmaster.language'); return value === 'en' || value === 'ar' ? value : 'fr'; } catch { return 'fr'; }
  }
  constructor() {
    effect(() => { try { localStorage.setItem('quizmaster.language', this.langue()); } catch { /* Preferences are optional. */ } });
    effect(() => { this.document.documentElement.lang = this.langue(); this.document.documentElement.dir = this.langue() === 'ar' ? 'rtl' : 'ltr'; });
  }
  async init(): Promise<void> {
    try {
      const [fr, en, ar] = await Promise.all((['fr', 'en', 'ar'] as Langue[]).map((lang) => firstValueFrom(this.http.get<Record<string, string>>(`assets/i18n/${lang}.json`))));
      this.dictionaries.set({fr, en, ar});
    } catch { this.failed.set(true); }
  }
  t(key: string, values: Record<string, string | number> = {}): string {
    let result = this.dictionaries()[this.langue()][key] ?? key;
    for (const [name, value] of Object.entries(values)) result = result.replaceAll(`{${name}}`, String(value));
    return result;
  }
  text(value: Texte): string { return typeof value === 'string' ? value : value[this.langue()]; }
  date(value: string): string { return new Intl.DateTimeFormat(this.langue(), {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(value)); }
}
