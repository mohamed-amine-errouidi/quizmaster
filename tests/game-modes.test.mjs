import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_MODES, finishModeAnswers, summarizeMode, upsertExamAnswer } from '../src/app/core/game-modes.ts';
const bank = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const quiz = {...bank[0],questions:bank[0].questions.slice(0,5)};
const right = q => ({questionId:q.id,choixIndex:q.bonneReponse});
const wrong = q => ({questionId:q.id,choixIndex:(q.bonneReponse+1)%4});

test('mode configuration specifies the six distinct rule sets', () => {
  assert.equal(Object.keys(GAME_MODES).length,6);
  assert.equal(GAME_MODES.classique.questionSeconds,15);
  assert.equal(GAME_MODES.entrainement.questionSeconds,null);
  assert.equal(GAME_MODES.entrainement.competitive,false);
  assert.equal(GAME_MODES.examen.globalSeconds,600);
  assert.equal(GAME_MODES.examen.editableAnswers,true);
  assert.equal(GAME_MODES.survie.initialLives,3);
  assert.equal(GAME_MODES.challenge.questionSeconds,10);
  assert.equal(GAME_MODES['chrono-global'].globalSeconds,300);
});

test('scores distinguish correct, incorrect, timed out and unanswered', () => {
  const a=[right(quiz.questions[0]),wrong(quiz.questions[1]),{questionId:quiz.questions[2].id,choixIndex:null}];
  const s=summarizeMode('classique',quiz,a);
  assert.equal(s.score,1); assert.equal(s.correct,1); assert.equal(s.wrong,1); assert.equal(s.unanswered,1);
  assert.equal(summarizeMode('chrono-global',quiz,a).score,0);
  assert.equal(summarizeMode('survie',quiz,a).lives,1);
});

test('challenge score uses milliseconds, caps speed and rewards each third consecutive correct answer', () => {
  const a=quiz.questions.map(q=>({...right(q),remainingMs:5000}));
  const s=summarizeMode('challenge',quiz,a);
  assert.equal(s.score,800); assert.equal(s.speedBonus,250); assert.equal(s.streakBonus,50); assert.equal(s.bestStreak,5);
  const broken=[a[0],a[1],wrong(quiz.questions[2]),a[3],a[4]];
  assert.equal(summarizeMode('challenge',quiz,broken).streakBonus,0);
  assert.equal(summarizeMode('challenge',quiz,[{...a[0],remainingMs:20000}]).score,200);
});

test('exam answers can be replaced; submission fills unanswered questions', () => {
  const q=quiz.questions[0];
  let answers=upsertExamAnswer(quiz,[],q.id,(q.bonneReponse+1)%4);
  answers=upsertExamAnswer(quiz,answers,q.id,q.bonneReponse);
  assert.equal(answers.length,1); assert.equal(answers[0].choixIndex,q.bonneReponse);
  assert.equal(upsertExamAnswer(quiz,answers,q.id,9).length,1);
  const done=finishModeAnswers(quiz,answers);
  assert.equal(done.length,5); assert.equal(done.filter(a=>a.choixIndex===null).length,4);
});
