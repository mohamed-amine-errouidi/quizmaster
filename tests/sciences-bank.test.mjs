import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryId, makeSessionQuiz } from '../src/app/core/quiz-logic.ts';

const quizzes = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const sciences = quizzes.filter(q => categoryId(q) === 'sciences');
const questions = sciences.flatMap(q => q.questions);

test('science has exactly three levels with 90 unique translated questions and explanations', () => {
  assert.equal(sciences.length, 3);
  assert.deepEqual(sciences.map(q => q.difficulte).sort(), ['difficile', 'facile', 'moyen']);
  assert.ok(sciences.every(q => q.questions.length === 30));
  assert.equal(questions.length, 90);
  assert.equal(new Set(questions.map(q => q.id)).size, 90);
  for (const lang of ['fr', 'en', 'ar']) {
    assert.equal(new Set(questions.map(q => q.enonce[lang])).size, 90);
    for (const q of questions) {
      assert.ok(q.enonce[lang]?.trim(), `${q.id}: question ${lang}`);
      assert.ok(q.explication?.[lang]?.trim(), `${q.id}: explanation ${lang}`);
      assert.equal(q.choix.length, 4);
      assert.ok(q.choix.every(choice => choice[lang]?.trim()), `${q.id}: choices ${lang}`);
      assert.equal(new Set(q.choix.map(choice => choice[lang].trim())).size, 4, q.id);
      assert.ok(Number.isInteger(q.bonneReponse) && q.bonneReponse >= 0 && q.bonneReponse < 4);
    }
  }
});

test('independent calculations match declared numerical answers and units', () => {
  const checks = [
    ['sciences-moyen-01', 120/20, 'm/s'], ['sciences-moyen-02', 72/3.6, 'm/s'],
    ['sciences-moyen-03', 750/1000, 'kg'], ['sciences-moyen-04', 2*10, 'N'],
    ['sciences-moyen-05', 3*2, 'N'], ['sciences-moyen-06', 0.5*2*3**2, 'J'],
    ['sciences-moyen-19', 12/4, 'A'], ['sciences-moyen-26', 250/1000, 'L'],
    ['sciences-moyen-27', 2.5*100, 'cm'], ['sciences-moyen-28', 27+273.15, 'K'],
    ['sciences-moyen-29', 5*2, 'J'], ['sciences-moyen-30', 200/100, 'g/cm³'],
    ['sciences-difficile-01', 12/4, 'm/s²'], ['sciences-difficile-04', 500-200, 'J'],
    ['sciences-difficile-05', 1*4200*10, 'J'], ['sciences-difficile-07', 300/150, 'm'],
    ['sciences-difficile-08', 1/50, 's'], ['sciences-difficile-11', 6*2**2, 'W'],
    ['sciences-difficile-12', 3+6, 'Ω'], ['sciences-difficile-13', 1/(1/6+1/6), 'Ω'],
    ['sciences-difficile-15', 0.5/2, 'mol/L'], ['sciences-difficile-16', 1*100/500, 'mol/L'],
    ['sciences-difficile-17', 18/18, 'mol'],
  ];
  for (const [id, expected, unit] of checks) {
    const q = questions.find(question => question.id === id);
    assert.ok(q, id);
    const answer = q.choix[q.bonneReponse].en;
    assert.ok(Math.abs(Number.parseFloat(answer) - expected) < 1e-9, id);
    assert.equal(answer.slice(answer.indexOf(' ') + 1), unit, id);
  }
  const scientific = questions.find(q => q.id === 'sciences-difficile-30');
  assert.equal(scientific.choix[scientific.bonneReponse].en, `${2*3*1} × 10⁻⁶ N`);
});

test('chemical balance answers conserve each element', () => {
  const equations = [
    ['sciences-difficile-18', [[2, 0], [0, 2], [2, 1]]],
    ['sciences-difficile-19', [[2, 0], [0, 2], [1, 3]]],
  ];
  for (const [id, atoms] of equations) {
    const q = questions.find(question => question.id === id);
    const [a, b, c] = q.choix[q.bonneReponse].en.split(',').map(Number);
    for (let element = 0; element < 2; element++) assert.equal(a*atoms[0][element] + b*atoms[1][element], c*atoms[2][element], id);
  }
});

test('science sessions choose ten questions without immediate repetition and preserve answers', () => {
  for (const quiz of sciences) for (let n = 0; n < 50; n++) {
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
