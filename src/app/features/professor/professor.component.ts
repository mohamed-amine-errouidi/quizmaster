import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { downloadFile } from '../../core/download';
import { parseQuizzes } from '../../core/quiz-logic';
import { I18nService } from '../../core/services/i18n.service';
import { PlatformService } from '../../core/services/platform.service';
import { QuizService } from '../../core/services/quiz.service';
import { errorKey } from '../../core/ui-errors';
import type { Quiz } from '../../shared/models/quiz.model';

@Component({
  selector: 'app-professor',
  imports: [RouterLink],
  templateUrl: './professor.component.html'
})
export class ProfessorComponent {
  readonly i = inject(I18nService);
  private readonly api = inject(PlatformService);
  private readonly local = inject(QuizService);
  private readonly destroy = inject(DestroyRef);
  readonly page = inject(ActivatedRoute).snapshot.routeConfig?.path;
  readonly quizzes = signal<Quiz[]>([]);
  readonly busy = signal(false);
  readonly issue = signal('');
  readonly notice = signal('');

  constructor() {
    if (this.page === 'quizzes') void this.run(async () => this.quizzes.set(await this.api.quizzes()));
  }

  async run(action: () => Promise<void>, refresh = false): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.issue.set('');
    this.notice.set('');
    try {
      await action();
      if (refresh) {
        this.quizzes.set(await this.api.quizzes());
        this.notice.set('saved');
      }
    } catch (error) {
      this.issue.set(errorKey(error));
    } finally {
      this.busy.set(false);
    }
  }

  duplicate(quiz: Quiz): void {
    const title = typeof quiz.titre === 'string'
      ? this.i.t('quizCopy', {title: quiz.titre})
      : {fr: quiz.titre.fr + ' (copie)', en: quiz.titre.en + ' (copy)', ar: quiz.titre.ar + ' (نسخة)'};
    void this.run(async () => { await this.api.saveQuiz({...quiz, titre: title}); }, true);
  }

  remove(quiz: Quiz): void {
    if (window.confirm(this.i.t('deleteQuizConfirm', {title: this.i.text(quiz.titre)}))) {
      void this.run(() => this.api.deleteQuiz(quiz.id), true);
    }
  }

  migrateLocal(): void {
    if (!window.confirm(this.i.t('copyLocalConfirm'))) return;
    void this.run(async () => {
      for (const quiz of this.local.legacyQuizzes()) {
        if (this.destroy.destroyed) break;
        await this.api.saveQuiz(quiz, null, 'local:' + quiz.id);
      }
    }, true);
  }

  importBank(): void {
    if (!window.confirm(this.i.t('copyBankConfirm'))) return;
    void this.run(async () => {
      for (const quiz of this.local.builtIn()) {
        if (this.destroy.destroyed) break;
        await this.api.saveQuiz(quiz, null, 'bank:' + quiz.id);
      }
    }, true);
  }

  importFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void this.run(async () => {
      let quizzes: Quiz[];
      try { quizzes = parseQuizzes(JSON.parse(await file.text())); }
      catch { throw new Error('invalidImport'); }
      for (const quiz of quizzes) {
        if (this.destroy.destroyed) break;
        await this.api.saveQuiz(quiz);
      }
    }, true);
  }

  export(): void {
    downloadFile('quizmaster-quizzes.json', JSON.stringify(this.quizzes(), null, 2), 'application/json');
  }
}
