import { summarizeMode } from './game-modes.ts';
import type { EntreeClassement, Difficulte, Question, Quiz, Reponse, Resultat, Texte } from '../shared/models/quiz.model';

export const QUESTION_SECONDS = 15;
export const GLOBAL_SECONDS = 300;
export const LEGACY_STORAGE_KEY = 'quizmaster.data.v1';
export const STORAGE_KEY = 'quizmaster.data.v2';
export interface StoredData { quizzes: Quiz[]; history: Resultat[]; rankings: EntreeClassement[]; }
export function remainingSeconds(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
export function scoreQuiz(quiz: Quiz, answers: Reponse[]): number {
  return quiz.questions.reduce((score: number, question) => score +
    (answers.find((answer: Reponse) => answer.questionId === question.id)?.choixIndex === question.bonneReponse ? 1 : 0), 0);
}
export function finalScore(quiz: Quiz, answers: Reponse[], expired: boolean): number {
  return Math.max(0, scoreQuiz(quiz, answers) - (expired ? 1 : 0));
}
export function completeAnswers(quiz: Quiz, answers: Reponse[]): Reponse[] {
  return quiz.questions.map((question) => ({questionId: question.id, choixIndex: answers.find((answer) => answer.questionId === question.id)?.choixIndex ?? null}));
}
export function rankEntries(entries: EntreeClassement[], quizId: string, mode?: 'classique' | 'global-historique' | 'examen' | 'survie' | 'challenge' | 'chrono-global'): EntreeClassement[] {
  return entries.filter((entry) => entry.quizId === quizId && entry.mode === mode)
    .sort((a, b) => b.score - a.score || Date.parse(a.debut) - Date.parse(b.debut) || Date.parse(a.date) - Date.parse(b.date)).slice(0, 5);
}
export function addResult(data: StoredData, result: Resultat): StoredData {
  if (data.history.some((entry) => entry.id === result.id) || data.rankings.some((entry) => entry.id === result.id)) return data;
  if (result.mode === 'entrainement') return {...data, history: [result, ...data.history].slice(0, 10)};
  const entry: EntreeClassement = {id: result.id, quizId: result.quizId, pseudo: result.pseudo, score: result.score, total: result.total, date: result.date, debut: result.debut};
  if (result.mode === 'classique' || result.mode === 'global-historique' || result.mode === 'examen' || result.mode === 'survie' || result.mode === 'challenge' || result.mode === 'chrono-global') entry.mode = result.mode;
  return {...data, history: [result, ...data.history].slice(0, 10), rankings: [...data.rankings.filter((old) => old.quizId !== result.quizId || old.mode !== entry.mode), ...rankEntries([...data.rankings, entry], result.quizId, entry.mode)]};
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function nonempty(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
export function isText(value: unknown): value is Texte {
  return nonempty(value) || (record(value) && ['fr', 'en', 'ar'].every((key) => nonempty(value[key])));
}
/** Stable category key; legacy French labels map to the built-in identifiers. */
export function categoryId(quiz: Quiz): string {
  if (quiz.categoryId) return quiz.categoryId;
  const label = typeof quiz.categorie === 'string' ? quiz.categorie : quiz.categorie.fr;
  const normalized = label.trim().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return normalized || 'autre';
}
function isQuizWithMinimum(value: unknown, minimum: number): value is Quiz {
  if (!record(value) || !nonempty(value['id']) || (value['categoryId'] !== undefined && !nonempty(value['categoryId'])) || !isText(value['titre']) || !isText(value['categorie']) || !['facile', 'moyen', 'difficile'].includes(String(value['difficulte'])) || !Array.isArray(value['questions']) || value['questions'].length < minimum) return false;
  const ids = new Set<string>();
  return value['questions'].every((q: unknown) => {
    if (!record(q) || !nonempty(q['id']) || ids.has(q['id']) || !isText(q['enonce']) || (q['niveau'] !== undefined && !['facile', 'moyen', 'difficile'].includes(String(q['niveau']))) || (q['langueEtudiee'] !== undefined && !['fr', 'en', 'ar'].includes(String(q['langueEtudiee']))) || (q['explication'] !== undefined && !isText(q['explication'])) || !Array.isArray(q['choix']) || q['choix'].length !== 4 || !q['choix'].every(isText) || typeof q['bonneReponse'] !== 'number' || !Number.isInteger(q['bonneReponse']) || q['bonneReponse'] < 0 || q['bonneReponse'] > 3) return false;
    ids.add(q['id']); return true;
  });
}
export function isQuiz(value: unknown): value is Quiz { return isQuizWithMinimum(value, 5); }
export function parseQuizzes(value: unknown): Quiz[] {
  const list: unknown[] = Array.isArray(value) ? value : [value];
  if (!list.length || !list.every(item => isQuiz(item)) || new Set(list.map((quiz) => quiz.id)).size !== list.length) throw new Error('invalidImport');
  return list;
}
export function isResult(value: unknown): value is Resultat {
  if (!record(value) || (value['mode'] !== undefined && value['mode'] !== 'classique' && value['mode'] !== 'global-historique' && value['mode'] !== 'entrainement' && value['mode'] !== 'examen' && value['mode'] !== 'survie' && value['mode'] !== 'challenge' && value['mode'] !== 'chrono-global') || !isQuizWithMinimum(value['quiz'], value['mode'] === 'survie' ? 1 : 5) || !nonempty(value['id']) || value['quizId'] !== value['quiz'].id || !nonempty(value['pseudo']) || !validDate(value['date']) || !validDate(value['debut']) || value['total'] !== value['quiz'].questions.length || typeof value['chronoGlobal'] !== 'boolean' || typeof value['tempsGlobalExpire'] !== 'boolean' || !Array.isArray(value['reponses'])) return false;
  const quiz = value['quiz'];
  const answers = value['reponses'];
  if (answers.length !== quiz.questions.length || !answers.every((r: unknown, i: number) => record(r) && r['questionId'] === quiz.questions[i].id && (r['choixIndex'] === null || (typeof r['choixIndex'] === 'number' && Number.isInteger(r['choixIndex']) && r['choixIndex'] >= 0 && r['choixIndex'] <= 3)))) return false;
  if (value['tempsGlobalExpire'] && !value['chronoGlobal']) return false;
  if (value['mode'] === 'entrainement' && (value['chronoGlobal'] || value['tempsGlobalExpire'])) return false;
  if (value['mode'] === 'classique' && value['chronoGlobal']) return false;
  if (value['mode'] === 'global-historique' && !value['chronoGlobal']) return false;
  if (value['mode'] === 'examen' && !value['chronoGlobal']) return false;
  if (value['mode'] === 'survie') {
    if (value['chronoGlobal'] || value['tempsGlobalExpire'] || !record(value['survie'])) return false;
    const stats = survivalStats(quiz, answers as Reponse[]);
    const meta = value['survie'];
    const level = quiz.questions[quiz.questions.length - 1].niveau ?? quiz.difficulte;
    if (meta['correct'] !== stats.correct || meta['wrong'] !== stats.wrong || meta['unanswered'] !== stats.unanswered || meta['lives'] !== stats.lives || meta['bestStreak'] !== stats.bestStreak || meta['maxDifficulty'] !== level || typeof meta['durationMs'] !== 'number' || !Number.isFinite(meta['durationMs']) || meta['durationMs'] < 0 || stats.wrong + stats.unanswered > 3) return false;
  }
  if (value['mode'] === 'chrono-global') return value['chronoGlobal'] && value['score'] === summarizeMode('chrono-global', quiz, answers as Reponse[]).score;
  if (value['mode'] === 'challenge') {
    if (value['chronoGlobal'] || value['tempsGlobalExpire'] || !answers.every((r: Reponse) => typeof r.remainingMs === 'number' && Number.isFinite(r.remainingMs) && r.remainingMs >= 0 && r.remainingMs <= 10000 && (r.choixIndex !== null || r.remainingMs === 0))) return false;
    return value['score'] === summarizeMode('challenge', quiz, answers as Reponse[]).score;
  }
  const expected = value['mode'] === 'examen' ? scoreQuiz(quiz, answers as Reponse[]) : finalScore(quiz, answers as Reponse[], value['tempsGlobalExpire']);
  // Legacy attempts did not record a penalty; preserve their historical scores.
  if (value['penalite'] === undefined) return value['score'] === scoreQuiz(quiz, answers as Reponse[]);
  return value['penalite'] === scoreQuiz(quiz, answers as Reponse[]) - expected && value['score'] === expected;
}
function validDate(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
function isRanking(value: unknown): value is EntreeClassement {
  return record(value) && (value['mode'] === undefined || value['mode'] === 'classique' || value['mode'] === 'global-historique' || value['mode'] === 'examen' || value['mode'] === 'survie' || value['mode'] === 'challenge' || value['mode'] === 'chrono-global') && nonempty(value['id']) && nonempty(value['quizId']) && nonempty(value['pseudo']) && validDate(value['date']) && validDate(value['debut']) && typeof value['score'] === 'number' && Number.isInteger(value['score']) && typeof value['total'] === 'number' && Number.isInteger(value['total']) && value['total'] >= (value['mode'] === 'survie' ? 1 : 5) && value['score'] >= (value['mode'] === 'chrono-global' ? -value['total'] : 0) && value['score'] <= (value['mode'] === 'challenge' ? value['total'] * 200 + Math.floor(value['total'] / 3) * 50 : value['total']);
}
export function parseStoredData(raw: string | null): StoredData {
  if (raw === null) return {quizzes: [], history: [], rankings: []};
  const value: unknown = JSON.parse(raw);
  if (!record(value) || !Array.isArray(value['quizzes']) || !value['quizzes'].every(item => isQuiz(item)) || !Array.isArray(value['history']) || !value['history'].every(isResult) || !Array.isArray(value['rankings']) || !value['rankings'].every(isRanking)) throw new Error('storageReadError');
  const rankings = value['rankings'];
  return {quizzes: value['quizzes'], history: value['history'].slice(0, 10), rankings: [...new Set(rankings.map((r) => r.quizId))].flatMap((id) => [...rankEntries(rankings, id), ...rankEntries(rankings, id, 'classique'), ...rankEntries(rankings, id, 'global-historique'), ...rankEntries(rankings, id, 'examen'), ...rankEntries(rankings, id, 'survie'), ...rankEntries(rankings, id, 'challenge'), ...rankEntries(rankings, id, 'chrono-global')])};
}

export interface TimeoutState {
  index: number;
  answers: Reponse[];
  questionDeadline: number | null;
  finished: boolean;
  globalExpired: boolean;
  endedAt?: number;
}
/** Resolve elapsed wall-clock deadlines, including when a browser tab was asleep. */
export function resolveTimeouts(quiz: Quiz, index: number, answers: Reponse[], questionDeadline: number | null, globalDeadline: number | null, now: number, questionSeconds = QUESTION_SECONDS): TimeoutState {
  let next = index; let deadline = questionDeadline; const updated = [...answers];
  // Resolve the earliest event first. The global deadline wins exact ties.
  while (deadline !== null && now >= deadline && (globalDeadline === null || deadline < globalDeadline)) {
    const question = quiz.questions[next];
    if (!updated.some((answer) => answer.questionId === question.id)) updated.push({questionId: question.id, choixIndex: null});
    if (next + 1 === quiz.questions.length) return {index: next, answers: updated, questionDeadline: null, finished: true, globalExpired: false, endedAt: deadline};
    next++; deadline += questionSeconds * 1000;
  }
  if (globalDeadline !== null && now >= globalDeadline) return {index: next, answers: completeAnswers(quiz, updated), questionDeadline: null, finished: true, globalExpired: true, endedAt: globalDeadline};
  return {index: next, answers: updated, questionDeadline: deadline, finished: false, globalExpired: false};
}

/** Content key is independent of identifier and answer order, for recent-question avoidance. */
export function questionContentKey(question: Question): string {
  const prompt = typeof question.enonce === 'string' ? question.enonce : question.enonce.fr;
  return prompt.trim().normalize('NFKC').replace(/\s+/g, ' ').toLocaleLowerCase('fr');
}
/** Creates an independent playable snapshot while preserving correct answers. */
export function makeSessionQuiz(quiz: Quiz, recentIds: string[] = [], random: () => number = Math.random, generated: Question[] = []): Quiz {
  const shuffle = <T>(items: T[]): T[] => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  const recent = new Set(recentIds);
  const isRecent = (q: Question): boolean => recent.has(q.id) || recent.has(`content:${questionContentKey(q)}`);
  const bankKeys = new Set(quiz.questions.map(questionContentKey));
  const bankIds = new Set(quiz.questions.map(q => q.id));
  const accepted: Question[] = []; const used = new Set<string>(); const usedIds = new Set<string>();
  for (const q of generated) {
    const valid = isQuiz({...quiz, questions: [q, ...quiz.questions.slice(0, 4)]});
    if (!valid || !q.explication || !isText(q.explication)) continue;
    const choices = q.choix.map(choice => typeof choice === 'string' ? choice : choice.fr);
    if (new Set(choices.map(choice => choice.trim().normalize('NFKC'))).size !== 4) continue;
    const key = questionContentKey(q);
    if (accepted.length >= 4 || bankIds.has(q.id) || usedIds.has(q.id) || bankKeys.has(key) || used.has(key) || isRecent(q)) continue;
    used.add(key); usedIds.add(q.id); accepted.push(q);
  }
  const candidates = [...shuffle(quiz.questions.filter(q => !isRecent(q))), ...shuffle(quiz.questions.filter(isRecent))];
  const questions = shuffle([...candidates.slice(0, 10 - accepted.length), ...accepted]).map(question => {
    const indices = shuffle([0, 1, 2, 3]);
    return {...question, choix: indices.map(index => question.choix[index]) as typeof question.choix, bonneReponse: indices.indexOf(question.bonneReponse)};
  });
  return {...quiz, questions};
}

/** Derive lives and streak from the recorded answers: each question counts at most once. */
export function survivalStats(quiz: Quiz, answers: readonly Reponse[]): {correct: number; wrong: number; unanswered: number; lives: number; streak: number; bestStreak: number} {
  let correct = 0, wrong = 0, unanswered = 0, streak = 0, bestStreak = 0;
  for (const q of quiz.questions) {
    const answer = answers.find(a => a.questionId === q.id);
    if (!answer) continue;
    if (answer.choixIndex === null) { unanswered++; streak = 0; }
    else if (answer.choixIndex === q.bonneReponse) { correct++; streak++; bestStreak = Math.max(bestStreak, streak); }
    else { wrong++; streak = 0; }
  }
  return {correct, wrong, unanswered, lives: Math.max(0, 3 - wrong - unanswered), streak, bestStreak};
}

/** Catch up expired questions in chronological order, stopping exactly at the third life. */
export function resolveSurvivalTimeouts(quiz: Quiz, index: number, answers: Reponse[], deadline: number | null, now: number): TimeoutState & {endedAt?: number} {
  let next = index; let due = deadline; const updated = [...answers];
  while (due !== null && now >= due) {
    const question = quiz.questions[next];
    if (!question) return {index: Math.max(0, next - 1), answers: updated, questionDeadline: null, finished: true, globalExpired: false};
    if (!updated.some(a => a.questionId === question.id)) updated.push({questionId: question.id, choixIndex: null});
    if (survivalStats(quiz, updated).lives === 0 || next + 1 >= quiz.questions.length) return {index: next, answers: updated, questionDeadline: null, finished: true, globalExpired: false, endedAt:due};
    next++; due += QUESTION_SECONDS * 1000;
  }
  return {index: next, answers: updated, questionDeadline: due, finished: false, globalExpired: false};
}

/** Finite pool: five easy, five medium, then all remaining hard questions; custom quizzes keep their own level. */
export function makeSurvivalQuiz(original: Quiz, levels: Quiz[], generated: Partial<Record<Difficulte, Question[]>>, random: () => number): Quiz {
  const pool: Question[] = []; const ids = new Set<string>(), content = new Set<string>();
  const add = (q: Question, level: Difficulte): boolean => {
    const key = questionContentKey(q);
    if (ids.has(q.id) || content.has(key)) return false;
    ids.add(q.id); content.add(key); pool.push({...q, niveau:level}); return true;
  };
  const banks = levels.length ? (['facile','moyen','difficile'] as const).map(level => levels.find(q => q.difficulte === level)).filter((q): q is Quiz => !!q) : [original];
  for (const bank of banks) {
    const target = levels.length && bank.difficulte !== 'difficile' ? 5 : bank.questions.length + (generated[bank.difficulte]?.length ?? 0);
    const recent: string[] = [];
    // Every iteration adds at least one new question or terminates; the upper bound is the finite pool size.
    for (let round = 0; round <= target; round++) {
      const selected = makeSessionQuiz(bank, recent, random, round === 0 ? (generated[bank.difficulte] ?? []) : []);
      const available = selected.questions.filter(q => !ids.has(q.id) && !content.has(questionContentKey(q)));
      if (!available.length) break;
      const count = levels.length && bank.difficulte !== 'difficile' ? Math.min(5, available.length) : available.length;
      let added = 0;
      for (const q of available.slice(0, count)) if (add(q, bank.difficulte)) added++;
      for (const q of selected.questions) recent.push(q.id, `content:${questionContentKey(q)}`);
      if (!added || (levels.length && bank.difficulte !== 'difficile')) break;
    }
  }
  return {...original, questions:pool};
}
