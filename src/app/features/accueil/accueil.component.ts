import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { QuizService } from '../../core/services/quiz.service';
import { AuthService } from '../../core/services/auth.service';
import { CarteQuizComponent } from '../../shared/components/carte-quiz/carte-quiz.component';
@Component({selector: 'app-accueil', standalone: true, imports: [RouterLink, CarteQuizComponent], templateUrl: './accueil.component.html', styleUrl: './accueil.component.scss'})
export class AccueilComponent { readonly i = inject(I18nService); readonly quizzes = inject(QuizService); readonly auth = inject(AuthService); }
