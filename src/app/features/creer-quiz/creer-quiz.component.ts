import { Component, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { QuizService } from '../../core/services/quiz.service';
import { categoryId } from '../../core/quiz-logic';
import { correctChoice, minimumQuestions, requiredTrimmed } from '../../core/validators';
import type { Difficulte, Question, Quiz, Texte } from '../../shared/models/quiz.model';
type QuestionForm = FormGroup<{enonce: FormControl<string>; choix: FormArray<FormControl<string>>; bonneReponse: FormControl<number | null>}>;
@Component({selector: 'app-creer-quiz', standalone: true, imports: [ReactiveFormsModule], templateUrl: './creer-quiz.component.html', styleUrl: './creer-quiz.component.scss'})
export class CreerQuizComponent {
  readonly i = inject(I18nService); private readonly quizzes = inject(QuizService); private readonly router = inject(Router);
  readonly submitted = signal(false);
  readonly form = new FormGroup({titre: new FormControl('', {nonNullable: true, validators: [requiredTrimmed]}), categorie: new FormControl('', {nonNullable: true, validators: [requiredTrimmed]}), difficulte: new FormControl<Difficulte>('facile', {nonNullable: true, validators: [Validators.required]}), questions: new FormArray<QuestionForm>([], [minimumQuestions])});
  constructor() { for (let n = 0; n < 5; n++) this.addQuestion(); }
  get questions(): FormArray<QuestionForm> { return this.form.controls.questions; }
  addQuestion(): void { this.questions.push(new FormGroup({enonce: new FormControl('', {nonNullable: true, validators: [requiredTrimmed]}), choix: new FormArray(Array.from({length: 4}, () => new FormControl('', {nonNullable: true, validators: [requiredTrimmed]}))), bonneReponse: new FormControl<number | null>(null, [correctChoice])})); }
  removeQuestion(index: number): void { if (this.questions.length > 5) this.questions.removeAt(index); }
  moveQuestion(index: number, offset: number): void {
    const target = index + offset;
    if (target < 0 || target >= this.questions.length) return;
    const question = this.questions.at(index);
    this.questions.removeAt(index);
    this.questions.insert(target, question);
  }
  save(): void {
    this.submitted.set(true); this.form.markAllAsTouched();
    if (this.form.invalid) { setTimeout(() => document.querySelector<HTMLElement>('input.ng-invalid, textarea.ng-invalid, select.ng-invalid')?.focus()); return; }
    const value = this.form.getRawValue();
    const questions: Question[] = value.questions.map((q) => ({id: crypto.randomUUID(), enonce: q.enonce.trim(), choix: q.choix.map((choice) => choice.trim()) as [Texte, Texte, Texte, Texte], bonneReponse: q.bonneReponse!}));
    const quiz: Quiz = {id: crypto.randomUUID(), titre: value.titre.trim(), categorie: value.categorie.trim(), difficulte: value.difficulte, questions};
    quiz.categoryId = categoryId(quiz);
    this.quizzes.create(quiz); void this.router.navigate(['/quiz', quiz.id]);
  }
}
