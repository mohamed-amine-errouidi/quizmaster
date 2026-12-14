import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { csv, downloadFile } from '../../core/download';
import { I18nService } from '../../core/services/i18n.service';
import { PlatformService, type ReportRow } from '../../core/services/platform.service';
import { errorKey } from '../../core/ui-errors';

@Component({selector: 'app-professor-report', templateUrl: './report.component.html'})
export class ProfessorReportComponent {
  readonly i = inject(I18nService);
  private readonly api = inject(PlatformService);
  private readonly route = inject(ActivatedRoute);
  readonly participantsPage = this.route.snapshot.routeConfig?.path === 'students';
  readonly selectedExam = signal(this.route.snapshot.queryParamMap.get('exam') ?? '');
  readonly rows = signal<ReportRow[]>([]);
  readonly busy = signal(false);
  readonly issue = signal('');
  readonly exams = computed(() => Array.from(new Map(this.rows().map(row => [row.exam_id, row.title]))));
  readonly filtered = computed(() => this.rows().filter(row => !this.selectedExam() || row.exam_id === this.selectedExam()));
  readonly participants = computed(() => new Set(this.filtered().map(row => row.student_id)).size);
  readonly graded = computed(() => this.filtered().flatMap(row => row.result ? [row.result] : []));
  readonly meanPercent = computed(() => {
    const grades = this.graded();
    return grades.length ? Math.round(grades.reduce((sum, grade) => sum + 100 * grade.score / grade.max_score, 0) / grades.length) : 0;
  });
  readonly passRate = computed(() => {
    const grades = this.graded();
    return grades.length ? Math.round(100 * grades.filter(grade => grade.passed).length / grades.length) : 0;
  });

  constructor() { void this.load(); }

  async load(): Promise<void> {
    this.busy.set(true);
    this.issue.set('');
    try { this.rows.set(await this.api.report()); }
    catch (error) { this.issue.set(errorKey(error)); }
    finally { this.busy.set(false); }
  }

  export(): void {
    const labels = ['assessment', 'student', 'startedAt', 'submittedAt', 'score', 'maxScore', 'passed', 'submissionReason', 'violations'];
    const rows = this.filtered().map(row => [
      row.title, row.student, row.started_at, row.submitted_at ?? '', row.result?.score ?? '',
      row.result?.max_score ?? '', row.result ? this.i.t(row.result.passed ? 'yes' : 'no') : '',
      row.reason ? this.i.t('reason_' + row.reason) : '',
      row.violations.map(event => this.i.t('violation_' + event.kind) + ' (' + event.created_at + ')').join(' | ')
    ]);
    downloadFile('quizmaster-results.csv', '\uFEFF' + csv([labels.map(key => this.i.t(key)), ...rows]), 'text/csv;charset=utf-8');
  }
}
