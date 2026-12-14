import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { EntreeClassement, Quiz, Resultat } from '../../shared/models/quiz.model';
import { StorageService } from './storage.service';
import { addResult, parseQuizzes, rankEntries, type StoredData } from '../quiz-logic';
@Injectable({providedIn: 'root'})
export class QuizService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(StorageService);
  private readonly initial = signal<Quiz[]>([]);
  private readonly data = signal<StoredData>({quizzes: [], history: [], rankings: []});
  readonly issue = signal('');
  readonly loadFailed = signal(false);
  readonly latest = signal<Resultat | null>(null);
  readonly quizzes = computed(() => [...this.initial(), ...this.data().quizzes]);
  readonly history = computed(() => this.data().history);
  async init(): Promise<void> {
    try { this.data.set(this.storage.load()); }
    catch { this.issue.set('storageReadError'); }
    try { this.initial.set(parseQuizzes(await firstValueFrom(this.http.get<unknown>('assets/quiz.json')))); }
    catch { this.loadFailed.set(true); }
  }
  isInitial(id: string): boolean { return this.initial().some((quiz) => quiz.id === id); }
  find(id: string): Quiz | undefined { return this.quizzes().find((quiz) => quiz.id === id); }
  ranking(quizId: string, mode?: 'classique' | 'global-historique' | 'examen' | 'survie' | 'challenge' | 'chrono-global'): EntreeClassement[] { return rankEntries(this.data().rankings, quizId, mode); }
  private persist(data: StoredData): void {
    this.data.set(data);
    try { this.storage.save(data); this.issue.set(''); }
    catch { this.issue.set('storageWriteError'); }
  }
  create(quiz: Quiz): void { this.persist({...this.data(), quizzes: [...this.data().quizzes, quiz]}); }
  import(value: unknown): number {
    const quizzes = parseQuizzes(value).map((quiz) => ({...quiz, id: crypto.randomUUID()}));
    this.persist({...this.data(), quizzes: [...this.data().quizzes, ...quizzes]});
    return quizzes.length;
  }
  saveResult(result: Resultat): void { this.latest.set(result); this.persist(addResult(this.data(), result)); }
  result(id: string): Resultat | undefined { return this.latest()?.id === id ? this.latest() ?? undefined : this.history().find((entry) => entry.id === id); }
  clearHistory(): void { this.persist({...this.data(), history: []}); this.latest.set(null); }
  export(quiz?: Quiz): void {
    const blob = new Blob([JSON.stringify(quiz ?? this.quizzes(), null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = quiz ? `quiz-${quiz.id}.json` : 'quizmaster.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
