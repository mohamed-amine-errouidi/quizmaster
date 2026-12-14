import type { EntreeClassement, Quiz, Reponse, Resultat, Texte } from '../shared/models/quiz.model';

export const QUESTION_SECONDS = 15;
export const GLOBAL_SECONDS = 300;
export const STORAGE_KEY = 'quizmaster.data.v1';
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
export function rankEntries(entries: EntreeClassement[], quizId: string): EntreeClassement[] {
  return entries.filter((entry) => entry.quizId === quizId)
    .sort((a, b) => b.score - a.score || Date.parse(a.debut) - Date.parse(b.debut) || Date.parse(a.date) - Date.parse(b.date)).slice(0, 5);
}
export function addResult(data: StoredData, result: Resultat): StoredData {
  if (data.history.some((entry) => entry.id === result.id) || data.rankings.some((entry) => entry.id === result.id)) return data;
  const entry: EntreeClassement = {id: result.id, quizId: result.quizId, pseudo: result.pseudo, score: result.score, total: result.total, date: result.date, debut: result.debut};
  return {...data, history: [result, ...data.history].slice(0, 10), rankings: [...data.rankings.filter((old) => old.quizId !== result.quizId), ...rankEntries([...data.rankings, entry], result.quizId)]};
}
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function nonempty(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
export function isText(value: unknown): value is Texte {
  return nonempty(value) || (record(value) && ['fr', 'en', 'ar'].every((key) => nonempty(value[key])));
}
export function isQuiz(value: unknown): value is Quiz {
  if (!record(value) || !nonempty(value['id']) || !isText(value['titre']) || !isText(value['categorie']) || !['facile', 'moyen', 'difficile'].includes(String(value['difficulte'])) || !Array.isArray(value['questions']) || value['questions'].length < 5) return false;
  const ids = new Set<string>();
  return value['questions'].every((q: unknown) => {
    if (!record(q) || !nonempty(q['id']) || ids.has(q['id']) || !isText(q['enonce']) || !Array.isArray(q['choix']) || q['choix'].length !== 4 || !q['choix'].every(isText) || typeof q['bonneReponse'] !== 'number' || !Number.isInteger(q['bonneReponse']) || q['bonneReponse'] < 0 || q['bonneReponse'] > 3) return false;
    ids.add(q['id']); return true;
  });
}
export function parseQuizzes(value: unknown): Quiz[] {
  const list: unknown[] = Array.isArray(value) ? value : [value];
  if (!list.length || !list.every(isQuiz) || new Set(list.map((quiz) => quiz.id)).size !== list.length) throw new Error('invalidImport');
  return list;
}
export function isResult(value: unknown): value is Resultat {
  if (!record(value) || !isQuiz(value['quiz']) || !nonempty(value['id']) || value['quizId'] !== value['quiz'].id || !nonempty(value['pseudo']) || !validDate(value['date']) || !validDate(value['debut']) || value['total'] !== value['quiz'].questions.length || typeof value['chronoGlobal'] !== 'boolean' || typeof value['tempsGlobalExpire'] !== 'boolean' || !Array.isArray(value['reponses'])) return false;
  const quiz = value['quiz'];
  const answers = value['reponses'];
  if (answers.length !== quiz.questions.length || !answers.every((r: unknown, i: number) => record(r) && r['questionId'] === quiz.questions[i].id && (r['choixIndex'] === null || (typeof r['choixIndex'] === 'number' && Number.isInteger(r['choixIndex']) && r['choixIndex'] >= 0 && r['choixIndex'] <= 3)))) return false;
  if (value['tempsGlobalExpire'] && !value['chronoGlobal']) return false;
  const expected = finalScore(quiz, answers as Reponse[], value['tempsGlobalExpire']);
  // Legacy attempts did not record a penalty; preserve their historical scores.
  if (value['penalite'] === undefined) return value['score'] === scoreQuiz(quiz, answers as Reponse[]);
  return value['penalite'] === scoreQuiz(quiz, answers as Reponse[]) - expected && value['score'] === expected;
}
function validDate(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
function isRanking(value: unknown): value is EntreeClassement {
  return record(value) && nonempty(value['id']) && nonempty(value['quizId']) && nonempty(value['pseudo']) && validDate(value['date']) && validDate(value['debut']) && typeof value['score'] === 'number' && Number.isInteger(value['score']) && typeof value['total'] === 'number' && Number.isInteger(value['total']) && value['total'] >= 5 && value['score'] >= 0 && value['score'] <= value['total'];
}
export function parseStoredData(raw: string | null): StoredData {
  if (raw === null) return {quizzes: [], history: [], rankings: []};
  const value: unknown = JSON.parse(raw);
  if (!record(value) || !Array.isArray(value['quizzes']) || !value['quizzes'].every(isQuiz) || !Array.isArray(value['history']) || !value['history'].every(isResult) || !Array.isArray(value['rankings']) || !value['rankings'].every(isRanking)) throw new Error('storageReadError');
  const rankings = value['rankings'];
  return {quizzes: value['quizzes'], history: value['history'].slice(0, 10), rankings: [...new Set(rankings.map((r) => r.quizId))].flatMap((id) => rankEntries(rankings, id))};
}

export interface TimeoutState {
  index: number;
  answers: Reponse[];
  questionDeadline: number | null;
  finished: boolean;
  globalExpired: boolean;
}
/** Resolve elapsed wall-clock deadlines, including when a browser tab was asleep. */
export function resolveTimeouts(quiz: Quiz, index: number, answers: Reponse[], questionDeadline: number | null, globalDeadline: number | null, now: number): TimeoutState {
  if (globalDeadline !== null && now >= globalDeadline) return {index, answers: completeAnswers(quiz, answers), questionDeadline: null, finished: true, globalExpired: true};
  let next = index; let deadline = questionDeadline; const updated = [...answers];
  while (deadline !== null && now >= deadline) {
    const question = quiz.questions[next];
    if (!updated.some((answer) => answer.questionId === question.id)) updated.push({questionId: question.id, choixIndex: null});
    if (next + 1 === quiz.questions.length) return {index: next, answers: updated, questionDeadline: null, finished: true, globalExpired: false};
    next++; deadline += QUESTION_SECONDS * 1000;
  }
  return {index: next, answers: updated, questionDeadline: deadline, finished: false, globalExpired: false};
}
