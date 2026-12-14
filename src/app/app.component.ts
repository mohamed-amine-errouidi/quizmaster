import { DOCUMENT } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18nService } from './core/services/i18n.service';
import { QuizService } from './core/services/quiz.service';
import { LangueSelectorComponent } from './shared/components/langue-selector/langue-selector.component';
@Component({selector: 'app-root', standalone: true, imports: [RouterOutlet, RouterLink, RouterLinkActive, LangueSelectorComponent], templateUrl: './app.component.html', styleUrl: './app.component.scss'})
export class AppComponent {
  readonly i = inject(I18nService); readonly quizzes = inject(QuizService);
  private readonly document = inject(DOCUMENT);
  readonly dark = signal(false);
  constructor() { effect(() => this.document.documentElement.classList.toggle('dark', this.dark())); }
}
