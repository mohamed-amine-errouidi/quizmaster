import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryId, makeSessionQuiz } from '../src/app/core/quiz-logic.ts';

const quizzes = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const culture = quizzes.filter(q => categoryId(q) === 'culture-generale');
const questions = culture.flatMap(q => q.questions);

test('general knowledge has exactly three levels and ninety distinct translated questions', () => {
  assert.equal(culture.length, 3);
  assert.deepEqual(culture.map(q => q.difficulte).sort(), ['difficile', 'facile', 'moyen']);
  assert.ok(culture.every(q => q.questions.length === 30));
  assert.equal(questions.length, 90);
  assert.equal(new Set(questions.map(q => q.id)).size, 90);
  for (const lang of ['fr', 'en', 'ar']) {
    assert.equal(new Set(questions.map(q => q.enonce[lang])).size, 90, lang);
    for (const q of questions) {
      assert.ok(q.enonce[lang]?.trim(), `${q.id}: question ${lang}`);
      assert.ok(q.explication?.[lang]?.trim(), `${q.id}: explanation ${lang}`);
      assert.equal(q.choix.length, 4);
      assert.ok(q.choix.every(c => c[lang]?.trim()), `${q.id}: choices ${lang}`);
      assert.equal(new Set(q.choix.map(c => c[lang].trim())).size, 4, q.id);
      assert.ok(Number.isInteger(q.bonneReponse) && q.bonneReponse >= 0 && q.bonneReponse < 4);
    }
  }
});

test('each level selects ten unique questions, avoids the preceding session and keeps correct choices', () => {
  for (const quiz of culture) for (let n = 0; n < 50; n++) {
    const first = makeSessionQuiz(quiz);
    const second = makeSessionQuiz(quiz, first.questions.map(q => q.id));
    assert.equal(first.questions.length, 10); assert.equal(second.questions.length, 10);
    assert.equal(new Set(first.questions.map(q => q.id)).size, 10);
    assert.equal(new Set(second.questions.map(q => q.id)).size, 10);
    assert.ok(second.questions.every(q => !first.questions.some(old => old.id === q.id)));
    for (const q of [...first.questions, ...second.questions]) {
      const original = quiz.questions.find(question => question.id === q.id);
      assert.deepEqual(q.choix[q.bonneReponse], original.choix[original.bonneReponse]);
    }
  }
});
