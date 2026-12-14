import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { QuizService } from '../../core/services/quiz.service';
@Component({selector: 'app-resultats', standalone: true, imports: [RouterLink], templateUrl: './resultats.component.html', styleUrl: './resultats.component.scss'})
export class ResultatsComponent {
  readonly id = input.required<string>(); readonly i = inject(I18nService); readonly quizzes = inject(QuizService);
  readonly result = computed(() => this.quizzes.result(this.id()));
  readonly percentage = computed(() => this.result() ? Math.round(100 * this.result()!.score / this.result()!.total) : 0);
}
