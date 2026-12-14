import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { MODE_LABELS, PlatformService, type StudentExam } from '../../core/services/platform.service';
import { errorKey } from '../../core/ui-errors';

@Component({selector: 'app-student', imports: [FormsModule, RouterLink], templateUrl: './student.component.html'})
export class StudentComponent {
  readonly i = inject(I18nService);
  private readonly api = inject(PlatformService);
  private readonly router = inject(Router);
  readonly page = inject(ActivatedRoute).snapshot.routeConfig?.path;
  readonly modeLabels = MODE_LABELS;
  readonly exams = signal<StudentExam[]>([]);
  readonly busy = signal(false);
  readonly issue = signal('');
  readonly visible = computed(() => this.exams().filter(exam => this.page !== 'quizzes' || exam.mode !== 'examen'));
  readonly current = computed(() => this.visible().filter(exam => !exam.submitted_at && (
    !!exam.attempt_id || Date.parse(exam.starts_at) <= Date.parse(exam.server_now)
  )));
  readonly upcoming = computed(() => this.visible().filter(exam => Date.parse(exam.starts_at) > Date.parse(exam.server_now)));
  code = '';

  constructor() { void this.load(); }

  async load(): Promise<void> {
    await this.run(async () => this.exams.set(await this.api.studentExams()));
  }

  join(): void {
    void this.run(async () => {
      const id = await this.api.join(this.code.trim());
      await this.router.navigate(['/student/exam', id]);
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.issue.set('');
    try { await action(); }
    catch (error) { this.issue.set(errorKey(error)); }
    finally { this.busy.set(false); }
  }
}
