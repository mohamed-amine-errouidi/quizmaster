import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateQuestion } from '../src/app/core/question-generators.ts';
import { makeSessionQuiz } from '../src/app/core/quiz-logic.ts';

for (const kind of ['mathematiques', 'logique', 'informatique', 'sciences']) {
  test(`${kind}: all parameter combinations produce distinct choices and independently checked answers`, () => {
    for (let a = 2; a <= 9; a++) for (let b = 2; b <= 9; b++) {
      const q = generateQuestion(kind, a, b);
      const expected = kind === 'logique' ? a + 3 * b : kind === 'informatique' ? parseInt(`${a}${b}`, 16) : a * b;
      assert.equal(Number(q.choix[q.bonneReponse]), expected);
      assert.equal(new Set(q.choix).size, 4);
      for (const lang of ['fr', 'en', 'ar']) { assert.ok(q.enonce[lang]); assert.ok(q.explication[lang]); }
    }
    assert.throws(() => generateQuestion(kind, 1, 2), RangeError);
  });
}

test('two selections from a bank of 30 do not share questions and preserve the right choice', () => {
  const questions = Array.from({length: 30}, (_, i) => generateQuestion('mathematiques', 2 + Math.floor(i / 8), 2 + i % 8));
  const quiz = {id:'generated-test', titre:'Test', categorie:'Test', difficulte:'facile', questions};
  const first = makeSessionQuiz(quiz);
  const second = makeSessionQuiz(quiz, first.questions.map(q => q.id));
  assert.equal(first.questions.length, 10);
  assert.equal(second.questions.length, 10);
  assert.ok(second.questions.every(q => !first.questions.some(old => old.id === q.id)));
  for (const q of [...first.questions, ...second.questions]) {
    const original = questions.find(item => item.id === q.id);
    assert.equal(q.choix[q.bonneReponse], original.choix[original.bonneReponse]);
  }
});

test('selection remains disjoint across repeated independently shuffled sessions', () => {
  const questions = Array.from({length: 30}, (_, i) => generateQuestion('logique', 2 + Math.floor(i / 8), 2 + i % 8));
  const quiz = {id:'test', titre:'Test', categorie:'Test', difficulte:'facile', questions};
  let previous = [];
  for (let i = 0; i < 100; i++) {
    const current = makeSessionQuiz(quiz, previous);
    assert.equal(new Set(current.questions.map(q => q.id)).size, 10);
    assert.ok(current.questions.every(q => !previous.includes(q.id)));
    previous = current.questions.map(q => q.id);
  }
});
