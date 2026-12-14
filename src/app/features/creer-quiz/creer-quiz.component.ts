import { Component, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { PlatformService } from '../../core/services/platform.service';
import { errorKey } from '../../core/ui-errors';
import { categoryId } from '../../core/quiz-logic';
import { correctChoice, minimumQuestions, requiredTrimmed } from '../../core/validators';
import type { Difficulte, Langue, Question, Quiz, Texte } from '../../shared/models/quiz.model';
type QuestionForm = FormGroup<{enonce: FormControl<string>; choix: FormArray<FormControl<string>>; bonneReponse: FormControl<number | null>; explication: FormControl<string>; niveau: FormControl<Difficulte | ''>}>;
@Component({selector: 'app-creer-quiz', standalone: true, imports: [ReactiveFormsModule], templateUrl: './creer-quiz.component.html', styleUrl: './creer-quiz.component.scss'})
export class CreerQuizComponent {
  readonly i = inject(I18nService); private readonly quizzes = inject(PlatformService); private readonly router = inject(Router);
  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  readonly busy = signal(false);
  readonly issue = signal('');
  readonly available = signal(!this.id);
  private readonly originals = new WeakMap<QuestionForm, Question>();
  private original?: Quiz;
  private editLanguage: Langue = this.i.langue();
  readonly submitted = signal(false);
  readonly form = new FormGroup({titre: new FormControl('', {nonNullable: true, validators: [requiredTrimmed]}), categorie: new FormControl('', {nonNullable: true, validators: [requiredTrimmed]}), difficulte: new FormControl<Difficulte>('facile', {nonNullable: true, validators: [Validators.required]}), questions: new FormArray<QuestionForm>([], [minimumQuestions])});
  constructor() {
    if (this.id) void this.load(this.id);
    else for (let n = 0; n < 5; n++) this.addQuestion();
  }
  private async load(id: string): Promise<void> {
    this.busy.set(true);
    try {
      const quiz = (await this.quizzes.quizzes()).find(item => item.id === id);
      if (!quiz) throw new Error('requestFailed');
      this.original = quiz;
      this.editLanguage = this.i.langue();
      this.form.patchValue({titre: this.localized(quiz.titre), categorie: this.localized(quiz.categorie), difficulte: quiz.difficulte});
      quiz.questions.forEach(question => this.addQuestion(question));
      this.available.set(true);
    } catch (error) {
      this.issue.set(errorKey(error));
    } finally {
      this.busy.set(false);
    }
  }
  private localized(text: Texte): string { return typeof text === 'string' ? text : text[this.editLanguage]; }
  private preserveTranslation(text: string, original?: Texte): Texte {
    return original && typeof original !== 'string' ? {...original, [this.editLanguage]: text} : text;
  }
  get questions(): FormArray<QuestionForm> { return this.form.controls.questions; }
  addQuestion(question?: Question): void {
    if (this.questions.length >= 200) return;
    const row = new FormGroup({
      enonce: new FormControl(question ? this.localized(question.enonce) : '', {nonNullable: true, validators: [requiredTrimmed]}),
      choix: new FormArray(Array.from({length: 4}, (_, index) =>
        new FormControl(question ? this.localized(question.choix[index]) : '', {nonNullable: true, validators: [requiredTrimmed]}))),
      bonneReponse: new FormControl<number | null>(question?.bonneReponse ?? null, [correctChoice]),
      explication: new FormControl(question?.explication ? this.localized(question.explication) : '', {nonNullable: true}),
      niveau: new FormControl<Difficulte | ''>(question?.niveau ?? '', {nonNullable: true}),
    });
    if (question) this.originals.set(row, question);
    this.questions.push(row);
  }
  removeQuestion(index: number): void { if (this.questions.length > 5) this.questions.removeAt(index); }
  moveQuestion(index: number, offset: number): void {
    const target = index + offset;
    if (target < 0 || target >= this.questions.length) return;
    const question = this.questions.at(index);
    this.questions.removeAt(index);
    this.questions.insert(target, question);
  }
  async save(): Promise<void> {
    if (this.busy() || !this.available()) return;
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      setTimeout(() => document.querySelector<HTMLElement>('input.ng-invalid, textarea.ng-invalid, select.ng-invalid')?.focus());
      return;
    }
    const value = this.form.getRawValue();
    const questions: Question[] = value.questions.map((question, index) => {
      const original = this.originals.get(this.questions.at(index));
      return {
        ...original,
        id: original?.id ?? crypto.randomUUID(),
        enonce: this.preserveTranslation(question.enonce.trim(), original?.enonce),
        choix: question.choix.map((choice, n) => this.preserveTranslation(choice.trim(), original?.choix[n])) as Question['choix'],
        bonneReponse: question.bonneReponse!,
        explication: question.explication.trim() ? this.preserveTranslation(question.explication.trim(), original?.explication) : undefined,
        niveau: question.niveau || undefined
      };
    });
    const quiz: Quiz = {
      id: this.id ?? crypto.randomUUID(),
      titre: this.preserveTranslation(value.titre.trim(), this.original?.titre),
      categorie: this.preserveTranslation(value.categorie.trim(), this.original?.categorie),
      difficulte: value.difficulte, questions,
    };
    quiz.categoryId = categoryId(quiz);
    this.busy.set(true);
    this.issue.set('');
    try {
      await this.quizzes.saveQuiz(quiz, this.id);
      await this.router.navigateByUrl('/professor/quizzes');
    } catch (error) {
      this.issue.set(errorKey(error));
    } finally {
      this.busy.set(false);
    }
  }
}
