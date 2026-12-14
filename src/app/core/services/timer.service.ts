import { computed, effect, Injectable, signal } from '@angular/core';
import { GLOBAL_SECONDS, QUESTION_SECONDS, remainingSeconds } from '../quiz-logic';
@Injectable()
export class TimerService {
  readonly now = signal(Date.now());
  readonly running = signal(false);
  readonly questionDeadline = signal<number | null>(null);
  readonly globalDeadline = signal<number | null>(null);
  private readonly frozen = signal(QUESTION_SECONDS);
  readonly remaining = computed(() => this.questionDeadline() === null ? this.frozen() : remainingSeconds(this.questionDeadline()!, this.now()));
  readonly globalRemaining = computed(() => this.globalDeadline() === null ? GLOBAL_SECONDS : remainingSeconds(this.globalDeadline()!, this.now()));
  constructor() {
    effect((onCleanup) => {
      if (!this.running()) return;
      const tick = (): void => { this.now.set(Date.now()); };
      const interval = setInterval(tick, 100);
      document.addEventListener('visibilitychange', tick);
      window.addEventListener('focus', tick);
      onCleanup(() => { clearInterval(interval); document.removeEventListener('visibilitychange', tick); window.removeEventListener('focus', tick); });
    });
  }
  private questionSeconds = QUESTION_SECONDS;
  start(global: boolean, timedQuestion = true, globalSeconds = GLOBAL_SECONDS, questionSeconds = QUESTION_SECONDS): void {
    this.questionSeconds = questionSeconds;
    const now = Date.now(); this.now.set(now);
    this.globalDeadline.set(global ? now + globalSeconds * 1000 : null);
    if (timedQuestion) this.nextQuestion(now); else this.questionDeadline.set(null);
    this.running.set(global || timedQuestion);
  }
  nextQuestion(start = Date.now()): void { this.now.set(Date.now()); this.frozen.set(this.questionSeconds); this.questionDeadline.set(start + this.questionSeconds * 1000); }
  pauseQuestion(): void { this.frozen.set(this.remaining()); this.questionDeadline.set(null); }
  stop(): void { this.running.set(false); this.questionDeadline.set(null); this.globalDeadline.set(null); }
  format(seconds: number): string { return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }
}
