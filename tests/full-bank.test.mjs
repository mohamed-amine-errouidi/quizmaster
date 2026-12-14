import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryId, isQuiz, makeSessionQuiz } from '../src/app/core/quiz-logic.ts';

const quizzes = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const languages = ['fr', 'en', 'ar'];
const subjects = ['mathematiques', 'informatique', 'sciences', 'culture-generale', 'logique', 'langues'];

test('the predefined bank has six categories, three levels each, 18 quizzes and 540 questions', () => {
  assert.equal(quizzes.length, 18);
  assert.deepEqual([...new Set(quizzes.map(categoryId))].sort(), [...subjects].sort());
  assert.equal(new Set(quizzes.map(q => q.id)).size, 18);
  for (const id of subjects) {
    const category = quizzes.filter(q => categoryId(q) === id);
    assert.equal(category.length, 3, id);
    assert.deepEqual(category.map(q => q.difficulte).sort(), ['difficile', 'facile', 'moyen'], id);
  }
  assert.ok(quizzes.every(q => isQuiz(q) && q.questions.length === 30));
  const questions = quizzes.flatMap(q => q.questions);
  assert.equal(questions.length, 540);
  assert.equal(new Set(questions.map(q => q.id)).size, 540);
  for (const q of questions) {
    assert.equal(q.choix.length, 4, q.id);
    assert.ok(Number.isInteger(q.bonneReponse) && q.bonneReponse >= 0 && q.bonneReponse < 4, q.id);
    for (const lang of languages) {
      assert.ok(q.enonce[lang]?.trim(), `${q.id}: prompt ${lang}`);
      assert.ok(q.explication?.[lang]?.trim(), `${q.id}: explanation ${lang}`);
      assert.ok(q.choix.every(choice => choice[lang]?.trim()), `${q.id}: choices ${lang}`);
      assert.equal(new Set(q.choix.map(choice => choice[lang].trim())).size, 4, `${q.id}: distinct ${lang}`);
    }
  }
});

test('each level has ten questions per studied language and preserves the original French quiz', () => {
  const category = quizzes.filter(q => categoryId(q) === 'langues');
  assert.equal(category.find(q => q.id === 'langue-francaise').difficulte, 'moyen');
  for (const id of ['lang-1', 'lang-2', 'lang-3', 'lang-4', 'lang-5']) assert.ok(category.find(q => q.id === 'langue-francaise').questions.some(q => q.id === id));
  for (const quiz of category) for (const lang of languages) {
    const questions = quiz.questions.filter(q => q.langueEtudiee === lang);
    assert.equal(questions.length, 10, `${quiz.id}: ${lang}`);
    for (const q of questions) {
      // Examples are part of the question's content and remain in the studied language across UI locales.
      for (const choice of q.choix) assert.equal(choice.fr, choice.en, q.id), assert.equal(choice.en, choice.ar, q.id);
    }
  }
});

test('all 18 quizzes choose ten distinct questions and avoid the previous selection', () => {
  for (const quiz of quizzes) for (let n = 0; n < 25; n++) {
    const first = makeSessionQuiz(quiz), second = makeSessionQuiz(quiz, first.questions.map(q => q.id));
    assert.equal(first.questions.length, 10); assert.equal(second.questions.length, 10);
    assert.equal(new Set(first.questions.map(q => q.id)).size, 10);
    assert.equal(new Set(second.questions.map(q => q.id)).size, 10);
    assert.ok(second.questions.every(q => !first.questions.some(old => old.id === q.id)), quiz.id);
    for (const q of [...first.questions, ...second.questions]) {
      const original = quiz.questions.find(item => item.id === q.id);
      assert.deepEqual(q.choix[q.bonneReponse], original.choix[original.bonneReponse]);
      assert.equal(q.langueEtudiee, original.langueEtudiee);
    }
  }
});
