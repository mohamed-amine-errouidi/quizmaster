import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../core/services/i18n.service';
import type { Quiz } from '../../models/quiz.model';
@Component({selector: 'app-carte-quiz', standalone: true, imports: [RouterLink], templateUrl: './carte-quiz.component.html', styleUrl: './carte-quiz.component.scss'})
export class CarteQuizComponent { readonly quiz = input.required<Quiz>(); readonly i = inject(I18nService); }
