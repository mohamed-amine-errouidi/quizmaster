import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryId, makeSessionQuiz } from '../src/app/core/quiz-logic.ts';

const quizzes = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const maths = quizzes.filter(q => categoryId(q) === 'mathematiques');

test('mathematics has exactly three levels and 90 distinct translated questions', () => {
  assert.equal(maths.length, 3);
  assert.deepEqual(maths.map(q => q.difficulte).sort(), ['difficile', 'facile', 'moyen']);
  assert.equal(maths.reduce((n, q) => n + q.questions.length, 0), 90);
  const ids = new Set(), prompts = new Set();
  for (const quiz of maths) {
    assert.equal(quiz.questions.length, 30);
    for (const q of quiz.questions) {
      assert.ok(!ids.has(q.id), q.id); ids.add(q.id);
      assert.ok(!prompts.has(q.enonce.fr), q.enonce.fr); prompts.add(q.enonce.fr);
      assert.equal(q.choix.length, 4);
      assert.ok(Number.isInteger(q.bonneReponse) && q.bonneReponse >= 0 && q.bonneReponse < 4);
      for (const lang of ['fr', 'en', 'ar']) {
        assert.ok(q.enonce[lang]?.trim(), `${q.id}: question ${lang}`);
        assert.ok(q.explication?.[lang]?.trim(), `${q.id}: explanation ${lang}`);
        assert.ok(q.choix.every(choice => choice[lang]?.trim()), `${q.id}: choices ${lang}`);
        assert.equal(new Set(q.choix.map(choice => choice[lang].trim())).size, 4, `${q.id}: repeated choices ${lang}`);
      }
    }
  }
  assert.equal(ids.size, 90);
});

test('each mathematics level selects ten different questions and avoids the preceding ten', () => {
  for (const quiz of maths) for (let attempt = 0; attempt < 50; attempt++) {
    const first = makeSessionQuiz(quiz);
    const second = makeSessionQuiz(quiz, first.questions.map(q => q.id));
    assert.equal(first.questions.length, 10);
    assert.equal(new Set(first.questions.map(q => q.id)).size, 10);
    assert.equal(second.questions.length, 10);
    assert.equal(new Set(second.questions.map(q => q.id)).size, 10);
    assert.ok(second.questions.every(q => !first.questions.some(prev => q.id === prev.id)));
    for (const q of [...first.questions, ...second.questions]) {
      const original = quiz.questions.find(x => x.id === q.id);
      assert.deepEqual(q.choix[q.bonneReponse], original.choix[original.bonneReponse]);
    }
  }
});
