import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { QuizService } from '../../core/services/quiz.service';
@Component({selector: 'app-historique', standalone: true, imports: [RouterLink], templateUrl: './historique.component.html', styleUrl: './historique.component.scss'})
export class HistoriqueComponent { readonly i = inject(I18nService); readonly quizzes = inject(QuizService); }
