import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryId, makeSessionQuiz } from '../src/app/core/quiz-logic.ts';

const quizzes = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const logic = quizzes.filter(q => categoryId(q) === 'logique');
const questions = logic.flatMap(q => q.questions);
const get = id => { const q = questions.find(q => q.id === id); assert.ok(q, id); return q; };
const answer = id => { const q = get(id); return q.choix[q.bonneReponse].en; };
const permutations = xs => xs.length <= 1 ? [xs] : xs.flatMap((x, i) => permutations(xs.filter((_, j) => j !== i)).map(rest => [x, ...rest]));

test('logic has exactly three levels and 90 unique translated and explained questions', () => {
  assert.equal(logic.length, 3);
  assert.deepEqual(logic.map(q => q.difficulte).sort(), ['difficile', 'facile', 'moyen']);
  assert.ok(logic.every(q => q.questions.length === 30));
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
  for (const id of ['logic-1', 'logic-2', 'logic-3', 'logic-4', 'logic-5']) assert.ok(get(id));
});

test('the stated sequence rules and numeric puzzles yield their recorded answers', () => {
  const values = [
    ['logic-1', 30+12], ['logique-facile-01', 11+3], ['logique-facile-02', 24*2],
    ['logique-facile-03', 13-4], ['logique-facile-04', 7+2],
    ['logique-moyen-01', 13+8], ['logique-moyen-02', 14*3-1], ['logique-moyen-03', 8+13],
    ['logique-moyen-08', (30-12-8)/2], ['logique-moyen-09', 12], ['logique-moyen-12', 24/2*3],
    ['logique-moyen-17', 3*2/2], ['logique-moyen-18', 2*3], ['logique-moyen-20', 4*3/2],
    ['logique-moyen-23', 12], ['logique-moyen-25', 63], ['logique-moyen-26', 3*4+2*3],
    ['logique-moyen-28', 5*2+3], ['logique-difficile-07', 2],
    ['logique-difficile-13', 3*2], ['logique-difficile-14', 4*3/2],
    ['logique-difficile-21', 14+3], ['logique-difficile-22', 30],
  ];
  for (const [id, value] of values) assert.equal(Number.parseFloat(answer(id)), value, id);
  const ageSolutions = Array.from({length: 101}, (_, t) => t).filter(t => 36+t === 2*(12+t));
  assert.deepEqual(ageSolutions, [Number(answer('logique-moyen-09'))]);
  assert.equal(answer('logique-facile-05'), String.fromCharCode('D'.charCodeAt(0)+1));
  assert.equal(answer('logique-facile-06'), String.fromCharCode('G'.charCodeAt(0)+2));
  assert.equal(answer('logique-facile-07'), String.fromCharCode('C'.charCodeAt(0)-1));
});

test('truth tables verify AND, OR, NOT, XOR, implication and De Morgan equivalences', () => {
  const pairs = [false, true].flatMap(p => [false, true].map(q => [p,q]));
  const englishBool = value => value ? 'True' : 'False';
  assert.equal(answer('logique-difficile-01'), englishBool(true && false));
  assert.equal(answer('logique-difficile-02'), englishBool(false || true));
  assert.equal(answer('logique-difficile-03'), englishBool(true !== true));
  assert.equal(answer('logique-difficile-04'), englishBool(!false));
  assert.equal(Number(answer('logique-difficile-07')), pairs.filter(([p,q]) => p !== q).length);
  for (const [p,q] of pairs) {
    assert.equal(!(p && q), !p || !q);
    assert.equal(!(p || q), !p && !q);
    assert.equal((!p || q), (!(!q) || !p));
  }
  assert.deepEqual(pairs.filter(([p,q]) => !(!p || q)), [[true,false]]);
  assert.equal(answer('logique-difficile-05'), 'NOT P OR NOT Q');
  assert.equal(answer('logique-difficile-06'), 'NOT P AND NOT Q');
  assert.equal(answer('logique-difficile-08'), 'P true and Q false');
  assert.equal(answer('logique-difficile-09'), 'If NOT Q then NOT P');
});

test('all arrangements and box positions are enumerated for unique constraint solutions', () => {
  const cases = [
    ['logique-difficile-15', ['A','B','C'], p => p.indexOf('A') < p.indexOf('B') && p.indexOf('C') < p.indexOf('A')],
    ['logique-difficile-16', ['A','B','C'], p => p[1] === 'B' && p.indexOf('C') < p.indexOf('B') && p[0] !== 'A'],
    ['logique-difficile-17', ['1','2','3'], p => p[0] === '2' && p[2] > p[1]],
    ['logique-difficile-18', ['1','2','3'], p => p[1] === '2' && p.indexOf('1') > p.indexOf('3')],
    ['logique-difficile-25', ['A','B','C','D'], p => p.indexOf('C')+1 === p.indexOf('A') && p.indexOf('A') < p.indexOf('D') && p.indexOf('D') < p.indexOf('B')],
  ];
  for (const [id, objects, valid] of cases) {
    const solutions = permutations(objects).filter(valid).map(p => p.join(id.endsWith('-17') ? '' : ', '));
    assert.deepEqual(solutions, [answer(id)], id);
  }
  const locations = ['A','B','C'].filter(loc => [loc === 'B', loc === 'C', loc !== 'B'].filter(Boolean).length === 2);
  assert.deepEqual(locations.map(x => `In ${x}`), [answer('logique-difficile-24')]);
  const books = permutations(['A','B','C','D']).filter(p => p.indexOf('D') < p.indexOf('A') && p.indexOf('A') < p.indexOf('B') && p.indexOf('B') < p.indexOf('C'));
  assert.deepEqual(books.map(p => p[1]), [answer('logique-moyen-22')]);
  assert.deepEqual(Array.from({length: 9}, (_, i) => i + 11).filter(n => n%3 === 0 && n%4 === 0), [Number(answer('logique-moyen-23'))]);
  assert.deepEqual(Array.from({length: 90}, (_, i) => i + 10).filter(n => Math.floor(n/10) + n%10 === 9 && Math.floor(n/10) === 2*(n%10)), [Number(answer('logique-moyen-25'))]);
  const mid = permutations(['A','B','C']).filter(p => p.indexOf('A') < p.indexOf('B') && p.indexOf('B') < p.indexOf('C'));
  assert.deepEqual(mid.map(p => p[1]), [answer('logique-moyen-19')]);
  const rank = permutations(['Nora','Sam','Lea']).filter(p => p.indexOf('Nora') < p.indexOf('Sam') && p.indexOf('Sam') < p.indexOf('Lea'));
  assert.deepEqual(rank.map(p => p.join(', ')), [answer('logique-moyen-24')]);
});

test('logic sessions select ten distinct questions without repeating the preceding session', () => {
  for (const quiz of logic) for (let n = 0; n < 50; n++) {
    const first = makeSessionQuiz(quiz), second = makeSessionQuiz(quiz, first.questions.map(q => q.id));
    assert.equal(first.questions.length, 10); assert.equal(second.questions.length, 10);
    assert.equal(new Set(first.questions.map(q => q.id)).size, 10);
    assert.equal(new Set(second.questions.map(q => q.id)).size, 10);
    assert.ok(second.questions.every(q => !first.questions.some(old => old.id === q.id)));
    for (const q of [...first.questions, ...second.questions]) {
      const original = quiz.questions.find(item => item.id === q.id);
      assert.deepEqual(q.choix[q.bonneReponse], original.choix[original.bonneReponse]);
    }
  }
});
