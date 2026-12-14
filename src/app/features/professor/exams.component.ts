import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { MODE_LABELS, PlatformService, type ExamDraft, type ProfessorExam } from '../../core/services/platform.service';
import { errorKey } from '../../core/ui-errors';
import type { Quiz } from '../../shared/models/quiz.model';

function localInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

@Component({
  selector: 'app-professor-exams',
  imports: [FormsModule, RouterLink],
  templateUrl: './exams.component.html'
})
export class ProfessorExamsComponent {
  readonly i = inject(I18nService);
  private readonly api = inject(PlatformService);
  readonly modeLabels = MODE_LABELS;
  readonly modes = Object.keys(MODE_LABELS) as ExamDraft['mode'][];
  readonly exams = signal<ProfessorExam[]>([]);
  readonly quizzes = signal<Quiz[]>([]);
  readonly busy = signal(false);
  readonly issue = signal('');
  readonly notice = signal('');
  readonly editing = signal<string | null>(null);
  readonly showForm = signal(false);
  readonly canCreate = computed(() => this.quizzes().length > 0);
  draft: ExamDraft = this.blank();

  constructor() { void this.run(async () => this.reload()); }

  private blank(): ExamDraft {
    const now = Date.now();
    return {quiz: this.quizzes()[0]?.id ?? '', title: '', mode: 'examen',
      starts_at: localInput(new Date(now)), ends_at: localInput(new Date(now + 3600000)),
      duration_seconds: 600, points_per_correct: 1, pass_percent: 50, max_violations: 3, require_code: false};
  }

  private async reload(): Promise<void> {
    const [exams, quizzes] = await Promise.all([this.api.professorExams(), this.api.quizzes()]);
    this.exams.set(exams);
    this.quizzes.set(quizzes);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.issue.set('');
    this.notice.set('');
    try { await action(); }
    catch (error) { this.issue.set(errorKey(error)); }
    finally { this.busy.set(false); }
  }

  edit(exam?: ProfessorExam): void {
    this.editing.set(exam?.id ?? null);
    this.draft = exam ? {
      quiz: exam.quiz_id ?? '', title: exam.title, mode: exam.mode,
      starts_at: localInput(new Date(exam.starts_at)), ends_at: localInput(new Date(exam.ends_at)),
      duration_seconds: exam.duration_seconds, points_per_correct: exam.points_per_correct,
      pass_percent: exam.pass_percent, max_violations: exam.max_violations, require_code: !!exam.access_code
    } : this.blank();
    this.showForm.set(true);
  }

  save(): void {
    void this.run(async () => {
      const start = new Date(this.draft.starts_at);
      const end = new Date(this.draft.ends_at);
      if (!(end.getTime() - start.getTime() >= this.draft.duration_seconds * 1000) || end.getTime() <= Date.now()) {
        throw new Error('invalid_dates');
      }
      await this.api.saveExam(this.editing(), {...this.draft, starts_at: start.toISOString(), ends_at: end.toISOString()});
      this.showForm.set(false);
      await this.reload();
      this.notice.set('saved');
    });
  }

  toggle(exam: ProfessorExam): void {
    if (exam.published && !window.confirm(this.i.t('unpublishConfirm'))) return;
    void this.run(async () => {
      await this.api.publish(exam.id, !exam.published);
      await this.reload();
      this.notice.set('saved');
    });
  }

  release(exam: ProfessorExam): void {
    if (!exam.release_corrections && !window.confirm(this.i.t('releaseConfirm'))) return;
    void this.run(async () => {
      await this.api.release(exam.id, !exam.release_corrections);
      await this.reload();
      this.notice.set('saved');
    });
  }

  closed(exam: ProfessorExam): boolean { return Date.parse(exam.ends_at) <= Date.parse(exam.server_now); }
}
