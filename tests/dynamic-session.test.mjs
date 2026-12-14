import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateSessionQuestions, seededRandom } from '../src/app/core/question-generators.ts';
import { addResult, completeAnswers, finalScore, isQuiz, makeSessionQuiz, parseStoredData, questionContentKey, resolveTimeouts } from '../src/app/core/quiz-logic.ts';

const bank = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const kinds = ['mathematiques','informatique','sciences','logique'];
const levels = ['facile','moyen','difficile'];
const correct = q => Number(q.choix[q.bonneReponse]);
function expected(kind, level, variant, a, b) {
  if (variant >= 4) {
    const extra = variant === 4;
    if (kind === 'mathematiques' && level === 'facile') return a;
    if (kind === 'mathematiques' && level === 'moyen') return a*b;
    if (kind === 'mathematiques') return extra ? a+b : a;
    if (kind === 'informatique' && level === 'facile') return extra ? a*1024 : a+b;
    if (kind === 'informatique' && level === 'moyen') return extra ? b : 2*a;
    if (kind === 'informatique') return extra ? a*(a-1)/2 : a+1;
    if (kind === 'sciences' && level === 'facile') return extra ? a*1000 : a*60;
    if (kind === 'sciences' && level === 'moyen') return a*b;
    if (kind === 'sciences') return extra ? a : a*b;
    if (kind === 'logique' && level === 'facile') return extra ? a+3*b : a*8;
    if (kind === 'logique' && level === 'moyen') return a+b;
    return extra ? 1 : 2;
  }
  if (kind === 'mathematiques' && level === 'facile') return [a+b,a,a*b,a][variant];
  if (kind === 'mathematiques' && level === 'moyen') return [a,a*a,a,a*b][variant];
  if (kind === 'mathematiques') return [a,a,2*a*b,a+4*b][variant];
  if (kind === 'informatique' && level === 'facile') return [a*1024,a*8,a,a+b][variant];
  if (kind === 'informatique' && level === 'moyen') return [a*b,a+b,Math.max(a,b),2*a+b][variant];
  if (kind === 'informatique') return [a*(a+1)/2,a&b,a,4][variant];
  if (kind === 'sciences' && level === 'facile') return [a*1000,a*100,a*60,a*b][variant];
  if (kind === 'sciences' && level === 'moyen') return [a,a,a,a*b][variant];
  if (kind === 'sciences') return [a,a*b*b,a*b*b,a][variant];
  if (kind === 'logique' && level === 'facile') return variant < 2 ? a+3*b : a*8;
  if (kind === 'logique' && level === 'moyen') return variant === 3 ? a : a+b;
  return [2,a*(a-1)/2,1,a][variant];
}
for (const kind of kinds) for (const level of levels) test(`${kind}/${level}: 100 seeds are reproducible, diverse and correct`, () => {
  const unique = new Set();
  for (let seed=0; seed<100; seed++) {
    const questions = generateSessionQuestions(kind, level, seed);
    assert.deepEqual(questions, generateSessionQuestions(kind, level, seed));
    assert.equal(questions.length, 4);
    assert.equal(new Set(questions.map(questionContentKey)).size, 4);
    for (const q of questions) {
      const parts = q.id.split('-'); const [variant,a,b] = parts.slice(-3).map(Number);
      assert.equal(correct(q), expected(kind, level, variant,a,b), q.id);
      assert.equal(new Set(q.choix).size, 4, q.id);
      assert.ok(q.choix.every(choice => Number.isFinite(Number(choice))), q.id);
      for (const lang of ['fr','en','ar']) assert.ok(q.enonce[lang]?.trim() && q.explication[lang]?.trim(), q.id);
      unique.add(questionContentKey(q));
    }
  }
  assert.ok(unique.size > 10, `${kind}/${level}: ${unique.size}`);
});

test('dynamic session preserves 6 static and 4 generated questions, recent content and correct answers', () => {
  for (const kind of kinds) for (const level of levels) {
    const quiz = bank.find(q => q.categoryId === kind && q.difficulte === level);
    const excluded = quiz.questions.map(questionContentKey);
    const make = (seed, recent = []) => {
      const generated = generateSessionQuestions(kind,level,seed,[...excluded,...recent.filter(s => s.startsWith('content:')).map(s => s.slice(8))]);
      return makeSessionQuiz(quiz,recent,seededRandom(seed),generated);
    };
    const first = make(42);
    assert.equal(first.questions.length, 10);
    assert.equal(first.questions.filter(q => q.id.startsWith('generated-')).length, 4);
    const recent = first.questions.flatMap(q => [q.id,`content:${questionContentKey(q)}`]);
    const second = make(43,recent);
    assert.equal(second.questions.length, 10);
    assert.equal(second.questions.filter(q => q.id.startsWith('generated-')).length, 4);
    assert.ok(second.questions.every(q => !recent.includes(q.id) && !recent.includes(`content:${questionContentKey(q)}`)));
    assert.ok(isQuiz(first));
  }
});

test('invalid or colliding generated items fall back to static questions', () => {
  const quiz = bank[0];
  const bad = {...quiz.questions[0], id:'duplicate-content'};
  const generated = generateSessionQuestions('mathematiques','facile',8);
  const duplicateChoice = {...generated[0], choix:['1','1','2','3']};
  const session = makeSessionQuiz(quiz, [], seededRandom(1), [bad,duplicateChoice]);
  assert.equal(session.questions.length,10);
  assert.ok(session.questions.every(q => !q.id.startsWith('generated-') && q.id !== bad.id));
});

test('generated snapshot survives scoring, timeout, serialization and restoration', () => {
  const quiz = bank.find(q => q.categoryId === 'sciences' && q.difficulte === 'moyen');
  const generated = generateSessionQuestions('sciences','moyen',123,quiz.questions.map(questionContentKey));
  const session = makeSessionQuiz(quiz,[],seededRandom(123),generated);
  const answers = session.questions.map(q => ({questionId:q.id,choixIndex:q.bonneReponse}));
  const timeout = resolveTimeouts(session,0,[],15000,null,15000);
  assert.equal(timeout.index,1); assert.equal(timeout.answers[0].choixIndex,null);
  const score = finalScore(session,answers,false);
  const result = {id:'generated-test',quizId:session.id,quiz:session,pseudo:'Player',score,total:10,date:'2026-01-01T10:01:00Z',debut:'2026-01-01T10:00:00Z',reponses:completeAnswers(session,answers),chronoGlobal:false,tempsGlobalExpire:false,penalite:0};
  const stored = addResult({quizzes:[],history:[],rankings:[]},result);
  assert.deepEqual(parseStoredData(JSON.stringify(stored)).history[0],result);
  assert.equal(score,10);
});

test('built-in sessions retain the six-plus-four split across 100 seeds', () => {
  for (const kind of kinds) for (const level of levels) {
    const quiz = bank.find(q => q.categoryId === kind && q.difficulte === level);
    let recent = [];
    for (let seed = 0; seed < 100; seed++) {
      const excluded = [...quiz.questions.map(questionContentKey), ...recent.filter(v => v.startsWith('content:')).map(v => v.slice(8))];
      const generated = generateSessionQuestions(kind, level, seed, excluded);
      const session = makeSessionQuiz(quiz, recent, seededRandom(seed), generated);
      assert.equal(session.questions.length, 10, `${kind}/${level}/${seed}`);
      assert.equal(session.questions.filter(q => q.id.startsWith('generated-')).length, 4, `${kind}/${level}/${seed}`);
      assert.ok(session.questions.every(q => !recent.includes(q.id) && !recent.includes(`content:${questionContentKey(q)}`)));
      recent = session.questions.flatMap(q => [q.id, `content:${questionContentKey(q)}`]);
    }
  }
});

test('generated constraint systems have exactly one solution over the relevant integer domain', () => {
  for (let seed=0; seed<100; seed++) for (const q of generateSessionQuestions('logique','difficile',seed)) {
    const [variant,a,b] = q.id.split('-').slice(-3).map(Number);
    if (variant !== 3 && variant !== 5) continue;
    const solutions = [];
    for (let x=-20; x<=20; x++) for (let y=-20; y<=20; y++) {
      if (variant === 3 && x+y === a+b && x-y === a-b) solutions.push(x);
    }
    if (variant === 5) {
      for (const x of [1,2,3]) for (const y of [1,2,3]) for (const z of [1,2,3]) {
        if (new Set([x,y,z]).size === 3 && x<y && y<z) solutions.push(y);
      }
    }
    assert.deepEqual(solutions,[correct(q)],q.id);
  }
});

test('binary search worst-case comparison count is checked by executing a search', () => {
  for (let a=2; a<=9; a++) {
    const size = 2**a, data = Array.from({length:size},(_,i)=>2*i);
    let worst = 0;
    for (let target=-1; target<=size*2; target++) {
      let left=0,right=size-1,count=0;
      while (left<=right) { const mid=Math.floor((left+right)/2); count++; if (data[mid]===target) break; if (data[mid]<target) left=mid+1; else right=mid-1; }
      worst=Math.max(worst,count);
    }
    assert.equal(worst,a+1);
  }
});
