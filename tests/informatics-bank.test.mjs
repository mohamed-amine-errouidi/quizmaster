import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { categoryId, makeSessionQuiz } from '../src/app/core/quiz-logic.ts';

const quizzes = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const info = quizzes.filter(q => categoryId(q) === 'informatique');

test('catalogue contains eighteen quizzes, 540 questions and globally unique question ids', () => {
  assert.equal(quizzes.length, 18);
  const allQuestions = quizzes.flatMap(q => q.questions);
  assert.equal(allQuestions.length, 540);
  assert.equal(new Set(allQuestions.map(q => q.id)).size, 540);
});

test('informatics has three levels of 30 distinct translated and explained questions', () => {
  assert.equal(info.length, 3);
  assert.deepEqual(info.map(q => q.difficulte).sort(), ['difficile', 'facile', 'moyen']);
  const ids = new Set(), prompts = new Set();
  for (const quiz of info) {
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
        assert.equal(new Set(q.choix.map(choice => choice[lang].trim())).size, 4, `${q.id}: duplicate choices ${lang}`);
      }
    }
  }
  assert.equal(ids.size, 90);
});

test('each level selects ten unique questions, avoids the preceding session and preserves correct answers', () => {
  for (const quiz of info) for (let n = 0; n < 50; n++) {
    const first = makeSessionQuiz(quiz);
    const second = makeSessionQuiz(quiz, first.questions.map(q => q.id));
    assert.equal(first.questions.length, 10); assert.equal(second.questions.length, 10);
    assert.equal(new Set(first.questions.map(q => q.id)).size, 10);
    assert.equal(new Set(second.questions.map(q => q.id)).size, 10);
    assert.ok(second.questions.every(q => !first.questions.some(old => old.id === q.id)));
    for (const question of [...first.questions, ...second.questions]) {
      const original = quiz.questions.find(q => q.id === question.id);
      assert.deepEqual(question.choix[question.bonneReponse], original.choix[original.bonneReponse]);
    }
  }
});

test('JavaScript question snippets evaluate to their declared answers', async () => {
  const examples = [
    ['info-facile-22', '2 + 3 * 4'],
    ['info-moyen-01', 'let x = 4; x += 3; x'],
    ['info-moyen-02', "5 === '5'"],
    ['info-moyen-03', 'let count = 0; for (let i = 0; i < 4; i++) count++; count'],
    ['info-moyen-04', '[10, 20, 30][1]'],
    ['info-moyen-05', 'function double(x) { return x * 2; } double(6)'],
    ['info-moyen-06', 'let a = [1, 2]; a.push(3); JSON.stringify(a)'],
    ['info-moyen-08', 'true && false'],
    ['info-moyen-27', '[1, 2, 3].filter(x => x > 1).length'],
    ['info-difficile-06', 'function f(n) { return n <= 1 ? 1 : n * f(n - 1); } f(4)'],
    ['info-difficile-11', '[1, 2, 3].map(x => x * 2).reduce((a, b) => a + b, 0)'],
    ['info-difficile-12', 'Promise.resolve(3).then(x => x + 2)'],
    ['info-difficile-13', '(() => { let x = 1; const f = () => ++x; return f() + f(); })()'],
    ['info-difficile-29', '[1, 2, 3].reduce((acc, x) => acc + x * x, 0)'],
  ];
  const questions = info.flatMap(q => q.questions);
  for (const [id, code] of examples) {
    const question = questions.find(q => q.id === id);
    assert.ok(question, id);
    const actual = String(await runInNewContext(code, {}, {timeout: 1000}));
    assert.equal(actual.replaceAll(' ', ''), question.choix[question.bonneReponse].en.replaceAll(' ', ''), id);
  }
});
