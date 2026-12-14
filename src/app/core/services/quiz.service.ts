import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { EntreeClassement, Quiz, Resultat } from '../../shared/models/quiz.model';
import { StorageService } from './storage.service';
import { addResult, parseQuizzes, rankEntries, type StoredData } from '../quiz-logic';
import { AuthService } from './auth.service';
@Injectable({providedIn: 'root'})
export class QuizService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(StorageService);
  private readonly auth = inject(AuthService);
  private readonly initial = signal<Quiz[]>([]);
  readonly builtIn = this.initial.asReadonly();
  private readonly empty: StoredData = {quizzes: [], history: [], rankings: []};
  private readonly data = signal<StoredData>(this.empty);
  private readonly account = signal<string | undefined>(undefined);
  private readonly scopedData = computed(() => this.auth.profile()?.id === this.account() ? this.data() : this.empty);
  readonly issue = signal('');
  readonly loadFailed = signal(false);
  readonly latest = signal<Resultat | null>(null);
  readonly quizzes = computed(() => [...this.initial(), ...this.scopedData().quizzes]);
  readonly history = computed(() => this.scopedData().history);
  constructor() {
    let loadedAccount: string | undefined;
    effect(() => {
      const id = this.auth.profile()?.id;
      if (loadedAccount === id) return;
      loadedAccount = id;
      this.latest.set(null);
      this.issue.set('');
      this.data.set(this.empty);
      if (id) {
        try { this.data.set(this.storage.load(id)); }
        catch { this.issue.set('storageReadError'); }
      }
      this.account.set(id);
    });
  }
  legacyQuizzes(): Quiz[] { return this.storage.load().quizzes; }
  async init(): Promise<void> {
    try { this.initial.set(parseQuizzes(await firstValueFrom(this.http.get<unknown>('assets/quiz.json')))); }
    catch { this.loadFailed.set(true); }
  }
  isInitial(id: string): boolean { return this.initial().some((quiz) => quiz.id === id); }
  find(id: string): Quiz | undefined { return this.quizzes().find((quiz) => quiz.id === id); }
  ranking(quizId: string, mode?: 'classique' | 'global-historique' | 'examen' | 'survie' | 'challenge' | 'chrono-global'): EntreeClassement[] { return rankEntries(this.scopedData().rankings, quizId, mode); }
  private persist(data: StoredData): void {
    const id = this.auth.profile()?.id;
    if (!id || id !== this.account()) return;
    this.data.set(data);
    try { this.storage.save(id, data); this.issue.set(''); }
    catch { this.issue.set('storageWriteError'); }
  }
  import(value: unknown): number {
    const quizzes = parseQuizzes(value).map((quiz) => ({...quiz, id: crypto.randomUUID()}));
    this.persist({...this.data(), quizzes: [...this.scopedData().quizzes, ...quizzes]});
    return quizzes.length;
  }
  saveResult(result: Resultat): void { this.latest.set(result); this.persist(addResult(this.data(), result)); }
  result(id: string): Resultat | undefined { return this.account() === this.auth.profile()?.id ? (this.latest()?.id === id ? this.latest() ?? undefined : this.history().find(entry => entry.id === id)) : undefined; }
  clearHistory(): void { this.persist({...this.data(), history: []}); this.latest.set(null); }
  export(quiz?: Quiz): void {
    const blob = new Blob([JSON.stringify(quiz ?? this.quizzes(), null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = quiz ? `quiz-${quiz.id}.json` : 'quizmaster.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
