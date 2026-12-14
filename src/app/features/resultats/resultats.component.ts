import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { resultMetrics } from '../../core/result-metrics';
import { summarizeMode } from '../../core/game-modes';
import { QuizService } from '../../core/services/quiz.service';
@Component({selector: 'app-resultats', standalone: true, imports: [RouterLink], templateUrl: './resultats.component.html', styleUrl: './resultats.component.scss'})
export class ResultatsComponent {
  readonly id = input.required<string>(); readonly i = inject(I18nService); readonly quizzes = inject(QuizService);
  readonly result = computed(() => this.quizzes.result(this.id()));
  readonly metrics = computed(() => { const r = this.result(); return r ? resultMetrics(r) : null; });
  readonly chronoSummary = computed(() => { const r = this.result(); return r?.mode === 'chrono-global' ? summarizeMode('chrono-global', r.quiz, r.reponses) : null; });
  readonly challengeSummary = computed(() => { const r = this.result(); return r?.mode === 'challenge' ? summarizeMode('challenge', r.quiz, r.reponses) : null; });
  readonly maximum = computed(() => { const r = this.result(); return r?.mode === 'challenge' ? r.total * 200 + Math.floor(r.total / 3) * 50 : r?.total ?? 0; });
  mathDuration(ms: number): number { return Math.floor(ms / 1000); }
  readonly percentage = computed(() => this.metrics()?.percentage ?? 0);
  formatDuration(seconds: number): string { return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }
}
