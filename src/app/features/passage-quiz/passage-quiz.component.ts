import { Component, computed, effect, inject, input, OnDestroy, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { QuizService } from '../../core/services/quiz.service';
import { TimerService } from '../../core/services/timer.service';
import { requiredTrimmed } from '../../core/validators';
import { completeAnswers, finalScore, resolveTimeouts, scoreQuiz } from '../../core/quiz-logic';
import type { Reponse, Resultat } from '../../shared/models/quiz.model';
import { BarreProgressionComponent } from '../../shared/components/barre-progression/barre-progression.component';
@Component({selector: 'app-passage-quiz', standalone: true, imports: [ReactiveFormsModule, RouterLink, BarreProgressionComponent], providers: [TimerService], templateUrl: './passage-quiz.component.html', styleUrl: './passage-quiz.component.scss'})
export class PassageQuizComponent implements OnDestroy {
  readonly id = input.required<string>();
  readonly i = inject(I18nService); readonly quizzes = inject(QuizService); readonly timer = inject(TimerService); private readonly router = inject(Router);
  readonly quiz = computed(() => this.quizzes.find(this.id()));
  readonly ranking = computed(() => this.quizzes.ranking(this.id()));
  readonly nickname = new FormControl('', {nonNullable: true, validators: [requiredTrimmed]});
  readonly globalMode = new FormControl(true, {nonNullable: true});
  readonly started = signal(false); readonly finished = signal(false); readonly index = signal(0); readonly answers = signal<Reponse[]>([]);
  readonly question = computed(() => this.quiz()?.questions[this.index()]);
  readonly currentAnswer = computed(() => this.answers().find((answer) => answer.questionId === this.question()?.id));
  readonly score = computed(() => this.quiz() ? scoreQuiz(this.quiz()!, this.answers()) : 0);
  readonly progress = computed(() => this.index() + 1);
  private startTime = ''; private attemptId = ''; private pseudo = ''; private usesGlobal = true;
  constructor() {
    effect(() => { this.id(); untracked(() => this.reset()); });
    effect(() => { const now = this.timer.now(); if (this.started() && !this.finished()) untracked(() => this.reconcile(now)); });
  }
  private reset(): void { this.timer.stop(); this.started.set(false); this.finished.set(false); this.index.set(0); this.answers.set([]); this.nickname.reset(''); }
  start(): void {
    this.nickname.markAsTouched(); if (this.nickname.invalid || !this.quiz()) return;
    this.pseudo = this.nickname.value.trim(); this.usesGlobal = this.globalMode.value; this.startTime = new Date().toISOString(); this.attemptId = crypto.randomUUID();
    this.index.set(0); this.answers.set([]); this.finished.set(false); this.started.set(true); this.timer.start(this.usesGlobal); this.focusQuestion();
  }
  private reconcile(now: number): boolean {
    if (!this.started() || this.finished()) return false;
    const quiz = this.quiz(); if (!quiz) return false;
    const state = resolveTimeouts(quiz, this.index(), this.answers(), this.timer.questionDeadline(), this.timer.globalDeadline(), now);
    const advanced = state.index !== this.index();
    if (advanced || state.finished) this.answers.set(state.answers);
    if (state.finished) { this.finish(state.globalExpired); return false; }
    if (advanced) { this.index.set(state.index); this.timer.questionDeadline.set(state.questionDeadline); this.focusQuestion(); }
    return !advanced;
  }

  answer(choice: number): void {
    if (!this.reconcile(Date.now()) || this.currentAnswer()) return;
    const question = this.question(); if (!question) return;
    this.answers.update((answers) => [...answers, {questionId: question.id, choixIndex: choice}]); this.timer.pauseQuestion();
    setTimeout(() => document.getElementById('next-question')?.focus());
  }
  next(): void {
    if (!this.reconcile(Date.now()) || !this.currentAnswer()) return;
    if (this.index() + 1 === this.quiz()!.questions.length) { this.finish(false); return; }
    this.index.update((index) => index + 1); this.timer.nextQuestion(); this.focusQuestion();
  }
  private focusQuestion(): void { setTimeout(() => document.getElementById('question-heading')?.focus()); }
  private finish(expired: boolean): void {
    if (this.finished()) return;
    const quiz = this.quiz(); if (!quiz) return;
    this.finished.set(true); this.timer.stop();
    const answers = completeAnswers(quiz, this.answers());
    const result: Resultat = {id: this.attemptId, quizId: quiz.id, quiz: structuredClone(quiz), pseudo: this.pseudo, score: finalScore(quiz, answers, expired), penalite: scoreQuiz(quiz, answers) - finalScore(quiz, answers, expired), total: quiz.questions.length, date: new Date().toISOString(), debut: this.startTime, reponses: answers, chronoGlobal: this.usesGlobal, tempsGlobalExpire: expired};
    this.quizzes.saveResult(result); void this.router.navigate(['/resultats', result.id]);
  }
  ngOnDestroy(): void { this.timer.stop(); }
}
