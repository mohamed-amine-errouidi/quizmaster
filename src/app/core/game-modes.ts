import type { Quiz, Reponse } from '../shared/models/quiz.model';

export type GameMode = 'classique' | 'entrainement' | 'examen' | 'survie' | 'challenge' | 'chrono-global';
export interface ModeConfig {
  readonly questionSeconds: number | null;
  readonly globalSeconds: number | null;
  readonly immediateCorrection: boolean;
  readonly editableAnswers: boolean;
  readonly competitive: boolean;
  readonly initialLives: number | null;
}
export const GAME_MODES: Readonly<Record<GameMode, ModeConfig>> = {
  classique: {questionSeconds:15, globalSeconds:null, immediateCorrection:true, editableAnswers:false, competitive:true, initialLives:null},
  entrainement: {questionSeconds:null, globalSeconds:null, immediateCorrection:true, editableAnswers:false, competitive:false, initialLives:null},
  examen: {questionSeconds:null, globalSeconds:600, immediateCorrection:false, editableAnswers:true, competitive:true, initialLives:null},
  survie: {questionSeconds:15, globalSeconds:null, immediateCorrection:true, editableAnswers:false, competitive:true, initialLives:3},
  challenge: {questionSeconds:10, globalSeconds:null, immediateCorrection:true, editableAnswers:false, competitive:true, initialLives:null},
  'chrono-global': {questionSeconds:null, globalSeconds:300, immediateCorrection:true, editableAnswers:false, competitive:true, initialLives:null},
};

/** One source of truth for the selected card and the optional historical timer. */
export function modeLaunchSettings(mode: GameMode, legacyGlobal = false) {
  const config = GAME_MODES[mode];
  return {
    mode,
    training: mode === 'entrainement', exam: mode === 'examen', survival: mode === 'survie',
    challenge: mode === 'challenge', chronoGlobal: mode === 'chrono-global',
    global: config.globalSeconds !== null || (mode === 'classique' && legacyGlobal),
    timedQuestion: config.questionSeconds !== null,
    globalSeconds: config.globalSeconds ?? 300,
    questionSeconds: config.questionSeconds ?? 15,
  };
}

/** Remaining milliseconds are recorded at answer time, never reconstructed from a displayed clock. */
export interface ModeAnswer extends Reponse { remainingMs?: number; }
export interface ModeSummary {
  score: number;
  correct: number;
  wrong: number;
  unanswered: number;
  bestStreak: number;
  currentStreak: number;
  lives: number | null;
  speedBonus: number;
  streakBonus: number;
}
export function summarizeMode(mode: GameMode, quiz: Quiz, answers: readonly ModeAnswer[]): ModeSummary {
  const config = GAME_MODES[mode];
  let score = 0, correct = 0, wrong = 0, unanswered = 0, streak = 0, bestStreak = 0, speedBonus = 0, streakBonus = 0;
  let lives = config.initialLives;
  for (const question of quiz.questions) {
    const answer = answers.find(item => item.questionId === question.id);
    if (!answer) continue;
    if (answer.choixIndex === null) { unanswered++; streak = 0; if (lives !== null) lives = Math.max(0, lives - 1); continue; }
    if (answer.choixIndex !== question.bonneReponse) { wrong++; streak = 0; if (mode === 'chrono-global') score--; if (lives !== null) lives = Math.max(0, lives - 1); continue; }
    correct++; streak++; bestStreak = Math.max(bestStreak, streak);
    if (mode === 'challenge') {
      const remaining = Math.max(0, Math.min(10000, Number.isFinite(answer.remainingMs) ? answer.remainingMs! : 0));
      const speed = Math.floor(100 * remaining / 10000);
      const bonus = streak % 3 === 0 ? 50 : 0;
      speedBonus += speed; streakBonus += bonus; score += 100 + speed + bonus;
    } else score++;
  }
  return {score, correct, wrong, unanswered, bestStreak, currentStreak:streak, lives, speedBonus, streakBonus};
}

/** Ordered responses support editing in exam while keeping every question unique. */
export function upsertExamAnswer(quiz: Quiz, answers: readonly ModeAnswer[], questionId: string, choice: number): ModeAnswer[] {
  if (!quiz.questions.some(q => q.id === questionId) || !Number.isInteger(choice) || choice < 0 || choice > 3) return [...answers];
  return [...answers.filter(answer => answer.questionId !== questionId), {questionId, choixIndex:choice}];
}
export function finishModeAnswers(quiz: Quiz, answers: readonly ModeAnswer[]): ModeAnswer[] {
  return quiz.questions.map(q => answers.find(answer => answer.questionId === q.id) ?? {questionId:q.id, choixIndex:null});
}
