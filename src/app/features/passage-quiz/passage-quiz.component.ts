import { Component, computed, effect, inject, input, OnDestroy, signal, untracked } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { I18nService } from '../../core/services/i18n.service';
import { QuizService } from '../../core/services/quiz.service';
import { TimerService } from '../../core/services/timer.service';
import { requiredTrimmed } from '../../core/validators';
import { completeAnswers, finalScore, makeSessionQuiz, makeSurvivalQuiz, questionContentKey, resolveSurvivalTimeouts, resolveTimeouts, scoreQuiz, survivalStats } from '../../core/quiz-logic';
import { GAME_MODES, modeLaunchSettings, summarizeMode, upsertExamAnswer, type GameMode } from '../../core/game-modes';
import { generateSessionQuestions, seededRandom, type GeneratorKind } from '../../core/question-generators';
import type { Difficulte, Question, Quiz, Reponse, Resultat } from '../../shared/models/quiz.model';
import { BarreProgressionComponent } from '../../shared/components/barre-progression/barre-progression.component';
@Component({selector: 'app-passage-quiz', standalone: true, imports: [ReactiveFormsModule, RouterLink, BarreProgressionComponent], providers: [TimerService], templateUrl: './passage-quiz.component.html', styleUrl: './passage-quiz.component.scss'})
export class PassageQuizComponent implements OnDestroy {
  readonly auth = inject(AuthService);
  readonly id = input.required<string>();
  readonly i = inject(I18nService); readonly quizzes = inject(QuizService); readonly timer = inject(TimerService); private readonly router = inject(Router); private readonly route = inject(ActivatedRoute);
  private readonly sessionQuiz = signal<Quiz | null>(null);
  readonly quiz = computed(() => this.sessionQuiz() ?? this.quizzes.find(this.id()));
  ranking() { return this.quizzes.ranking(this.id(), !this.training.value && !this.exam.value && !this.survival.value && !this.challenge.value && this.chronoGlobal.value ? 'chrono-global' : !this.training.value && !this.exam.value && !this.survival.value && this.challenge.value ? 'challenge' : !this.training.value && !this.exam.value && this.survival.value ? 'survie' : !this.training.value && this.exam.value ? 'examen' : this.globalMode.value ? 'global-historique' : 'classique'); }
  readonly nickname = new FormControl('', {nonNullable: true, validators: [requiredTrimmed]});
  readonly selectedMode = signal<GameMode>('classique');
  readonly modes: readonly {id: GameMode; icon: string; title: string; description: string; duration: string; rules: string; points: string}[] = [
    {id:'classique', icon:'◆', title:'modeClassicTitle', description:'modeClassicDescription', duration:'modeClassicDuration', rules:'modeClassicRules', points:'modeClassicPoints'},
    {id:'entrainement', icon:'✦', title:'trainingMode', description:'modeTrainingDescription', duration:'modeTrainingDuration', rules:'modeTrainingRules', points:'modeTrainingPoints'},
    {id:'examen', icon:'▤', title:'examMode', description:'modeExamDescription', duration:'modeExamDuration', rules:'modeExamRules', points:'modeExamPoints'},
    {id:'survie', icon:'♥', title:'survivalMode', description:'modeSurvivalDescription', duration:'modeSurvivalDuration', rules:'modeSurvivalRules', points:'modeSurvivalPoints'},
    {id:'challenge', icon:'⚡', title:'challengeMode', description:'modeChallengeDescription', duration:'modeChallengeDuration', rules:'modeChallengeRules', points:'modeChallengePoints'},
    {id:'chrono-global', icon:'◷', title:'chronoGlobalMode', description:'modeGlobalDescription', duration:'modeGlobalDuration', rules:'modeGlobalRules', points:'modeGlobalPoints'},
  ];
  visibleModes() { return this.modes.filter(mode => mode.id !== 'examen' || this.auth.profile()?.role === 'professor'); }
  readonly globalMode = new FormControl(false, {nonNullable: true});
  selectMode(mode: GameMode): void {
    if (mode === 'examen' && this.auth.profile()?.role !== 'professor') mode = 'classique';
    this.selectedMode.set(mode);
    const settings = modeLaunchSettings(mode);
    this.training.setValue(settings.training); this.exam.setValue(settings.exam); this.survival.setValue(settings.survival);
    this.challenge.setValue(settings.challenge); this.chronoGlobal.setValue(settings.chronoGlobal);
  }
  plannedQuestions(quiz: Quiz): number { return Math.min(10, quiz.questions.length); }
  readonly training = new FormControl(false, {nonNullable: true});
  readonly exam = new FormControl(false, {nonNullable: true});
  readonly survival = new FormControl(false, {nonNullable: true});
  readonly challenge = new FormControl(false, {nonNullable: true});
  readonly chronoGlobal = new FormControl(false, {nonNullable: true});
  readonly usesChronoGlobal = signal(false);
  readonly usesChallenge = signal(false);
  readonly usesSurvival = signal(false);
  readonly marked = signal<number[]>([]);
  readonly started = signal(false); readonly finished = signal(false); readonly index = signal(0); readonly answers = signal<Reponse[]>([]);
  readonly question = computed(() => this.quiz()?.questions[this.index()]);
  readonly currentAnswer = computed(() => this.answers().find((answer) => answer.questionId === this.question()?.id));
  readonly score = computed(() => this.quiz() ? scoreQuiz(this.quiz()!, this.answers()) : 0);
  readonly chronoSummary = computed(() => this.quiz() ? summarizeMode('chrono-global', this.quiz()!, this.answers()) : null);
  readonly challengeSummary = computed(() => this.quiz() ? summarizeMode('challenge', this.quiz()!, this.answers()) : null);
  readonly progress = computed(() => this.index() + 1);
  readonly survivalSummary = computed(() => this.quiz() ? survivalStats(this.quiz()!, this.answers()) : {correct:0, wrong:0, unanswered:0, lives:3, streak:0, bestStreak:0});
  private startTime = ''; private attemptId = ''; private pseudo = ''; private usesGlobal = true; private usesTraining = false; readonly usesExam = signal(false);
  constructor() {
    effect(() => { this.id(); untracked(() => { this.reset(); const mode = this.route.snapshot.queryParamMap.get('mode'); if (mode && Object.hasOwn(GAME_MODES, mode)) this.selectMode(mode as GameMode); if (mode === 'classique' && this.route.snapshot.queryParamMap.get('historique') === '1') this.globalMode.setValue(true); }); });
    effect(() => { const now = this.timer.now(); if (this.started() && !this.finished()) untracked(() => this.reconcile(now)); });
  }
  private reset(): void { this.sessionQuiz.set(null); this.marked.set([]); this.usesExam.set(false); this.usesSurvival.set(false); this.usesChallenge.set(false); this.usesChronoGlobal.set(false); this.timer.stop(); this.started.set(false); this.finished.set(false); this.index.set(0); this.answers.set([]); this.nickname.reset(''); }
  start(): void {
    this.nickname.markAsTouched(); if (this.started() || this.nickname.invalid || !this.quiz()) return;
    const original = this.quizzes.find(this.id());
    if (!original) return;
    const recentKey = `quizmaster.recent.${this.auth.profile()?.id}.${original.id}`;
    let recent: string[] = [];
    try { const value: unknown = JSON.parse(localStorage.getItem(recentKey) ?? '[]'); if (Array.isArray(value)) recent = value.filter((v): v is string => typeof v === 'string'); } catch { /* Recent history is optional. */ }
    let seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const previousSeed = recent.find(value => value.startsWith('seed:'));
    if (previousSeed === `seed:${seed}`) seed = (seed + 1) >>> 0;
    const compatible: readonly string[] = ['mathematiques', 'informatique', 'sciences', 'logique'];
    let generated: Question[] = [];
    if (this.quizzes.isInitial(original.id) && original.categoryId && compatible.includes(original.categoryId)) {
      try {
        const excluded = [...original.questions.map(questionContentKey), ...recent.filter(value => value.startsWith('content:')).map(value => value.slice(8))];
        generated = generateSessionQuestions(original.categoryId as GeneratorKind, original.difficulte, seed, excluded);
      } catch { /* Fall back to static questions. */ }
    }
    const settings = modeLaunchSettings(this.selectedMode(), this.globalMode.value);
    const survival = settings.survival;
    this.usesSurvival.set(survival);
    this.usesChallenge.set(settings.challenge);
    this.usesChronoGlobal.set(settings.chronoGlobal);
    let session: Quiz;
    if (survival) {
      const levels = this.quizzes.isInitial(original.id) ? this.quizzes.quizzes().filter(q => this.quizzes.isInitial(q.id) && q.categoryId === original.categoryId) : [];
      const perLevel: Partial<Record<Difficulte, Question[]>> = {};
      if (levels.length && original.categoryId && compatible.includes(original.categoryId)) {
        for (const level of levels) {
          try { perLevel[level.difficulte] = generateSessionQuestions(original.categoryId as GeneratorKind, level.difficulte, seed + (level.difficulte === 'facile' ? 1 : level.difficulte === 'moyen' ? 2 : 3), level.questions.map(questionContentKey)); } catch { /* Static fallback. */ }
        }
      }
      session = makeSurvivalQuiz(original, levels, perLevel, seededRandom(seed));
    } else session = makeSessionQuiz(original, recent, seededRandom(seed), generated);
    this.sessionQuiz.set(session);
    try { localStorage.setItem(recentKey, JSON.stringify([`seed:${seed}`, ...session.questions.flatMap(q => [q.id, `content:${questionContentKey(q)}`])])); } catch { /* Play remains available without storage. */ }
    this.pseudo = this.nickname.value.trim(); this.usesTraining = settings.training; this.usesExam.set(settings.exam); this.usesGlobal = settings.global; this.startTime = new Date().toISOString(); this.attemptId = crypto.randomUUID();
    this.index.set(0); this.answers.set([]); this.finished.set(false); this.started.set(true); this.timer.start(settings.global, settings.timedQuestion, settings.globalSeconds, settings.questionSeconds); this.focusQuestion();
  }
  private reconcile(now: number): boolean {
    if (!this.started() || this.finished()) return false;
    const quiz = this.quiz(); if (!quiz) return false;
    const state = this.usesSurvival() ? resolveSurvivalTimeouts(quiz, this.index(), this.answers(), this.timer.questionDeadline(), now) : resolveTimeouts(quiz, this.index(), this.answers(), this.timer.questionDeadline(), this.timer.globalDeadline(), now, this.usesChallenge() ? GAME_MODES.challenge.questionSeconds! : 15);
    const advanced = state.index !== this.index();
    if (advanced || state.finished) this.answers.set(state.answers);
    if (state.finished) { this.index.set(state.index); this.finish(state.globalExpired, 'endedAt' in state && typeof state.endedAt === 'number' ? state.endedAt : undefined); return false; }
    if (advanced) { this.index.set(state.index); this.timer.questionDeadline.set(state.questionDeadline); this.focusQuestion(); }
    return !advanced;
  }

  answer(choice: number): void {
    const now = Date.now();
    if (!this.reconcile(now) || (!this.usesExam() && this.currentAnswer())) return;
    const question = this.question(); if (!question) return;
    if (this.usesExam()) {
      this.answers.update((answers) => upsertExamAnswer(this.quiz()!, answers, question.id, choice));
      return;
    }
    const remainingMs = Math.max(0, Math.min(10000, (this.timer.questionDeadline() ?? 0) - now));
    this.answers.update((answers) => [...answers, this.usesChallenge() ? {questionId: question.id, choixIndex: choice, remainingMs} : {questionId: question.id, choixIndex: choice}]); this.timer.pauseQuestion();
    if (this.usesSurvival() && (this.survivalSummary().lives === 0 || this.index() + 1 === this.quiz()!.questions.length)) { this.finish(false); return; }
    setTimeout(() => document.getElementById('next-question')?.focus());
  }
  next(): void {
    if (!this.reconcile(Date.now())) return;
    if (this.usesExam()) { if (this.index() + 1 < this.quiz()!.questions.length) { this.index.update(index => index + 1); this.focusQuestion(); } else this.submitExam(); return; }
    if (!this.currentAnswer()) return;
    if (this.index() + 1 === this.quiz()!.questions.length) { this.finish(false); return; }
    this.index.update((index) => index + 1); if (!this.usesTraining && !this.usesChronoGlobal()) this.timer.nextQuestion(); this.focusQuestion();
  }
  navigateExam(index: number): void {
    if (!this.usesExam() || !this.reconcile(Date.now()) || index < 0 || index >= (this.quiz()?.questions.length ?? 0)) return;
    this.index.set(index); this.focusQuestion();
  }
  toggleMark(): void {
    if (!this.usesExam() || !this.reconcile(Date.now())) return;
    const index = this.index(); this.marked.update(items => items.includes(index) ? items.filter(item => item !== index) : [...items, index]);
  }
  submitExam(): void {
    if (!this.usesExam() || !this.reconcile(Date.now())) return;
    if (window.confirm(this.i.t('examConfirm'))) { if (this.reconcile(Date.now())) this.finish(false); }
  }
  private focusQuestion(): void { setTimeout(() => document.getElementById('question-heading')?.focus()); }
  private finish(expired: boolean, endedAt = Date.now()): void {
    if (this.finished()) return;
    const source = this.quiz(); if (!source) return;
    const quiz = this.usesSurvival() ? {...source, questions: source.questions.slice(0, this.index() + 1)} : source;
    this.finished.set(true); this.timer.stop();
    const answers = this.usesChallenge() ? quiz.questions.map(q => this.answers().find(a => a.questionId === q.id) ?? {questionId:q.id, choixIndex:null, remainingMs:0}).map(a => ({...a, remainingMs:a.remainingMs ?? 0})) : completeAnswers(quiz, this.answers());
    const result: Resultat = {id: this.attemptId, quizId: quiz.id, quiz: structuredClone(quiz), pseudo: this.pseudo, score: this.usesExam() ? scoreQuiz(quiz, answers) : finalScore(quiz, answers, expired), penalite: this.usesExam() ? 0 : scoreQuiz(quiz, answers) - finalScore(quiz, answers, expired), total: quiz.questions.length, date: new Date(endedAt).toISOString(), debut: this.startTime, reponses: answers, chronoGlobal: this.usesGlobal, tempsGlobalExpire: expired};
    if (this.usesChronoGlobal()) { result.mode = 'chrono-global'; result.score = summarizeMode('chrono-global', quiz, answers).score; result.penalite = 0; }
    if (this.usesChallenge()) { result.mode = 'challenge'; result.score = summarizeMode('challenge', quiz, answers).score; result.penalite = 0; }
    if (this.usesSurvival()) {
      const stats = survivalStats(quiz, answers);
      result.mode = 'survie';
      result.survie = {correct:stats.correct, wrong:stats.wrong, unanswered:stats.unanswered, lives:stats.lives, bestStreak:stats.bestStreak, durationMs:Math.max(0, endedAt - Date.parse(this.startTime)), maxDifficulty:quiz.questions[quiz.questions.length - 1].niveau ?? quiz.difficulte};
    }
    if (this.selectedMode() === 'classique') result.mode = this.usesGlobal ? 'global-historique' : 'classique';
    if (this.usesTraining) result.mode = 'entrainement';
    if (this.usesExam()) result.mode = 'examen';
    this.quizzes.saveResult(result); void this.router.navigate(['/resultats', result.id]);
  }
  ngOnDestroy(): void { this.timer.stop(); }
}
