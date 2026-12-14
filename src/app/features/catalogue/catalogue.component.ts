import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { QuizService } from '../../core/services/quiz.service';
import { AuthService } from '../../core/services/auth.service';
import { categoryId } from '../../core/quiz-logic';
import { CarteQuizComponent } from '../../shared/components/carte-quiz/carte-quiz.component';
@Component({selector: 'app-catalogue', standalone: true, imports: [RouterLink, CarteQuizComponent], templateUrl: './catalogue.component.html', styleUrl: './catalogue.component.scss'})
export class CatalogueComponent {
  readonly auth = inject(AuthService);
  readonly i = inject(I18nService); readonly quizzes = inject(QuizService);
  readonly category = signal(''); readonly difficulty = signal(''); readonly message = signal(''); readonly error = signal(false);
  readonly categories = computed(() => {
    const categories = new Map<string, string>();
    for (const quiz of this.quizzes.quizzes()) categories.set(categoryId(quiz), this.i.text(quiz.categorie));
    return [...categories.entries()].map(([key, label]) => ({key, label}));
  });
  readonly filtered = computed(() => this.quizzes.quizzes().filter((quiz) => (!this.category() || categoryId(quiz) === this.category()) && (!this.difficulty() || quiz.difficulte === this.difficulty())));
  selectCategory(event: Event): void { this.category.set((event.target as HTMLSelectElement).value); }
  selectDifficulty(event: Event): void { this.difficulty.set((event.target as HTMLSelectElement).value); }
  async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (!file) return;
    try { this.quizzes.import(JSON.parse(await file.text()) as unknown); this.error.set(false); this.message.set('importSuccess'); }
    catch { this.error.set(true); this.message.set('invalidImport'); }
    input.value = '';
  }
}
