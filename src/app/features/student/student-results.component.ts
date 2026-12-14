import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HistoriqueComponent } from '../historique/historique.component';
import { I18nService } from '../../core/services/i18n.service';
import { MODE_LABELS, PlatformService, type Correction, type StudentResult } from '../../core/services/platform.service';
import { errorKey } from '../../core/ui-errors';

@Component({
  selector: 'app-student-results',
  imports: [RouterLink, HistoriqueComponent],
  templateUrl: './student-results.component.html'
})
export class StudentResultsComponent {
  readonly i = inject(I18nService);
  private readonly api = inject(PlatformService);
  readonly history = inject(ActivatedRoute).snapshot.routeConfig?.path === 'history';
  readonly modeLabels = MODE_LABELS;
  readonly results = signal<StudentResult[]>([]);
  readonly selected = signal<string | null>(null);
  readonly corrections = signal<Correction[] | null>(null);
  readonly busy = signal(false);
  readonly issue = signal('');

  constructor() { void this.run(async () => this.results.set(await this.api.results())); }

  show(result: StudentResult): void {
    if (this.busy()) return;
    this.corrections.set(null);
    this.selected.set(result.attempt_id);
    void this.run(async () => this.corrections.set(await this.api.corrections(result.attempt_id)));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.issue.set('');
    try { await action(); }
    catch (error) { this.issue.set(errorKey(error)); }
    finally { this.busy.set(false); }
  }
}
