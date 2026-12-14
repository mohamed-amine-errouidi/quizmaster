import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink, type CanDeactivateFn } from '@angular/router';
import { ExamViolationQueue, type ExamViolation } from '../../core/exam-violation-queue';
import { deadlineOnMonotonicClock, secondsUntil } from '../../core/exam-timing';
import { AuthService } from '../../core/services/auth.service';
import { ExamSecurityService } from '../../core/services/exam-security.service';
import { I18nService } from '../../core/services/i18n.service';
import { isAttempt, MODE_LABELS, PlatformService, type Assessment, type Attempt } from '../../core/services/platform.service';
import { errorKey } from '../../core/ui-errors';

type AnswerAction = {action: 'answer'; question: string; choice: number};
type ViolationAction = {action: 'violation'} & ExamViolation;

@Component({
  selector: 'app-student-exam',
  imports: [RouterLink],
  providers: [ExamSecurityService],
  templateUrl: './exam.component.html'
})
export class StudentExamComponent {
  readonly i = inject(I18nService);
  private readonly document = inject(DOCUMENT);
  private readonly api = inject(PlatformService);
  private readonly auth = inject(AuthService);
  private readonly security = inject(ExamSecurityService);
  private readonly destroy = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly zone = viewChild<ElementRef<HTMLElement>>('zone');
  private readonly listeners = new AbortController();
  private generation = 0;
  private lastSync = -Infinity;
  private deadline = Infinity;
  private questionDeadline = Infinity;
  private starts = Infinity;
  private request: Promise<void> = Promise.resolve();
  private violations?: ExamViolationQueue;
  private pendingAnswer?: AnswerAction;

  readonly modeLabels = MODE_LABELS;
  readonly assessment = signal<Assessment | null>(null);
  readonly attempt = signal<Attempt | null>(null);
  readonly active = signal(false);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly waiting = signal(false);
  readonly issue = signal('');
  readonly saveStatus = signal('');
  readonly fallback = signal(false);
  readonly now = signal(performance.now());
  readonly remaining = signal(0);
  readonly questionRemaining = signal<number | null>(null);
  readonly upcoming = computed(() => { this.assessment(); return this.now() < this.starts; });
  readonly index = signal(0);
  readonly marked = signal<number[]>([]);
  readonly navigable = computed(() => {
    const mode = this.assessment()?.mode;
    return mode === 'examen' || mode === 'chrono-global';
  });
  readonly question = computed(() => this.attempt()?.questions[this.navigable() ? this.index() : 0]);

  constructor() {
    const timer = setInterval(() => this.tick(), 250);
    const subscription = this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) void this.load(id);
    });
    this.document.addEventListener('visibilitychange', () => {
      if (!this.document.hidden) { this.lastSync = -Infinity; this.tick(); }
    }, {signal: this.listeners.signal});
    this.document.defaultView?.addEventListener('online', () => {
      this.lastSync = -Infinity;
      this.tick();
    }, {signal: this.listeners.signal});
    this.destroy.onDestroy(() => {
      this.generation++;
      subscription.unsubscribe();
      clearInterval(timer);
      this.listeners.abort();
      this.security.exit(this.zone()?.nativeElement);
    });
  }

  private async load(id: string): Promise<void> {
    const generation = ++this.generation;
    this.security.exit(this.zone()?.nativeElement);
    this.assessment.set(null);
    this.attempt.set(null);
    this.active.set(false);
    this.saving.set(false);
    this.fallback.set(false);
    this.saveStatus.set('');
    this.marked.set([]);
    this.index.set(0);
    this.pendingAnswer = undefined;
    this.violations = undefined;
    this.issue.set('');
    this.loading.set(true);
    const sent = performance.now();
    try {
      const state = await this.api.exam(id);
      if (generation === this.generation) {
        const queue = this.apply(state, sent);
        if (queue?.next() && this.online()) this.flush();
      }
    } catch (error) {
      if (generation === this.generation) this.issue.set(errorKey(error));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  async enter(skipFullscreen = false): Promise<void> {
    const exam = this.assessment();
    const zone = this.zone()?.nativeElement;
    if (!exam || !zone || this.loading() || this.upcoming()) return;
    const generation = this.generation;
    this.loading.set(true);
    this.issue.set('');
    try {
      if (exam.mode === 'examen' && !skipFullscreen) await this.security.fullscreen(zone);
      const sent = performance.now();
      const state = await this.api.exam(exam.id, true);
      if (generation !== this.generation) return;
      this.apply(state, sent);
      if (isAttempt(state) && !state.submitted_at) {
        this.active.set(true);
        if (state.mode === 'examen') {
          this.security.monitor(zone, !skipFullscreen, event => this.record(event));
        }
        this.focusQuestion();
      }
    } catch (error) {
      if (generation !== this.generation) return;
      const key = errorKey(error);
      this.issue.set(key);
      if (key === 'fullscreenUnavailable') this.fallback.set(true);
      this.security.exit(zone);
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }

  returnToFullscreen(): void {
    const zone = this.zone()?.nativeElement;
    if (!zone) return;
    void this.security.fullscreen(zone).then(() => this.issue.set(''), error => this.issue.set(errorKey(error)));
  }

  private apply(state: Assessment | Attempt, sent: number): ExamViolationQueue | undefined {
    const received = performance.now();
    this.assessment.set(state);
    this.starts = deadlineOnMonotonicClock(state.starts_at, state.server_now, sent, received);
    this.lastSync = received;
    if (isAttempt(state)) {
      const previous = this.attempt();
      const studentId = this.auth.profile()?.id;
      if (state.mode === 'examen' && studentId && previous?.attempt_id !== state.attempt_id) {
        this.violations = new ExamViolationQueue(studentId, state.attempt_id, () => this.document.defaultView?.localStorage);
      }
      this.attempt.set(state);
      this.deadline = deadlineOnMonotonicClock(state.deadline, state.server_now, sent, received);
      this.questionDeadline = state.question_deadline
        ? deadlineOnMonotonicClock(state.question_deadline, state.server_now, sent, received) : Infinity;
      if (state.submitted_at) {
        this.active.set(false);
        this.pendingAnswer = undefined;
        this.violations?.clear();
        this.security.exit(this.zone()?.nativeElement);
      } else if (previous && !this.navigable() && state.current_index !== previous.current_index) {
        this.focusQuestion();
      }
    }
    this.updateClock(received);
    return this.violations;
  }

  private updateClock(now: number): void {
    this.now.set(now);
    this.remaining.set(Number.isFinite(this.deadline) ? secondsUntil(this.deadline, now) : 0);
    this.questionRemaining.set(Number.isFinite(this.questionDeadline) ? secondsUntil(Math.min(this.deadline, this.questionDeadline), now) : null);
  }

  private tick(): void {
    const now = performance.now();
    this.updateClock(now);
    const attempt = this.attempt();
    if (!attempt || attempt.submitted_at || this.loading() || this.waiting() || !this.online()) return;
    const expired = now >= Math.min(this.deadline, this.questionDeadline);
    const elapsed = now - this.lastSync;
    const due = elapsed >= 15000 || (elapsed >= 1500 && (expired || this.pendingAnswer || this.violations?.next()));
    if (due) this.flush('sync');
  }

  answer(question: string, choice: number): void {
    if (this.saving() || this.pendingAnswer || !this.active() || this.remaining() === 0 || this.questionRemaining() === 0) return;
    this.pendingAnswer = {action: 'answer', question, choice};
    this.saving.set(true);
    this.saveStatus.set('');
    this.flush();
  }

  private online(): boolean {
    return this.document.defaultView?.navigator.onLine !== false;
  }

  private record(event: ExamViolation): void {
    this.violations?.enqueue(event);
    if (this.online()) this.flush();
  }

  private flush(after?: 'sync' | 'submit'): void {
    if (this.waiting()) return;
    this.waiting.set(true);
    const generation = this.generation;
    const violations = this.violations;
    this.request = this.request.then(async () => {
      try {
        while (this.attempt()?.submitted_at === null && generation === this.generation) {
          const event = violations?.next();
          const action: AnswerAction | ViolationAction | undefined = this.pendingAnswer ??
            (event && {action: 'violation', ...event});
          if (!action) break;
          const state = await this.send(action, generation);
          if (!state || generation !== this.generation) return;
          if (action.action === 'answer') {
            this.pendingAnswer = undefined;
            this.saving.set(false);
            this.saveStatus.set(state.answers[action.question] === action.choice ? 'answerSaved' : 'answerTooLate');
          } else {
            violations?.acknowledge(action.event_id);
          }
        }
        if (after && generation === this.generation && this.attempt()?.submitted_at === null) {
          await this.send({action: after}, generation);
        }
      } catch (error) {
        if (generation === this.generation) this.issue.set(errorKey(error));
      } finally {
        this.waiting.set(false);
      }
    });
  }

  private async send(action: AnswerAction | ViolationAction | {action: 'submit' | 'sync'}, generation: number): Promise<Attempt | undefined> {
    const attempt = this.attempt();
    if (!attempt || generation !== this.generation) return;
    const sent = performance.now();
    this.lastSync = sent;
    const state = await this.api.attempt(attempt.attempt_id, action);
    if (generation !== this.generation) return;
    this.issue.set('');
    this.apply(state, sent);
    return state;
  }

  submit(): void {
    if (this.waiting() || this.saving() || !this.active() || !window.confirm(this.i.t('examConfirm'))) return;
    this.flush('submit');
  }

  select(index: number): void { this.index.set(index); this.focusQuestion(); }

  toggleMark(): void {
    const index = this.index();
    this.marked.update(items => items.includes(index) ? items.filter(item => item !== index) : [...items, index]);
  }

  format(seconds: number): string {
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  private focusQuestion(): void {
    setTimeout(() => this.zone()?.nativeElement.querySelector<HTMLElement>('#assessment-question')?.focus());
  }

  canLeave(): boolean {
    return !this.auth.profile() || !this.active() || window.confirm(this.i.t('leaveAssessment'));
  }
}

export const leaveExamGuard: CanDeactivateFn<StudentExamComponent> = component => component.canLeave();
