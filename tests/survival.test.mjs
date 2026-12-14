import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addResult, isQuiz, isResult, makeSurvivalQuiz, parseStoredData, questionContentKey, rankEntries, resolveSurvivalTimeouts, survivalStats } from '../src/app/core/quiz-logic.ts';
import { generateSessionQuestions, seededRandom } from '../src/app/core/question-generators.ts';
const bank=JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url),'utf8'));
const quiz=bank.find(q=>q.categoryId==='mathematiques' && q.difficulte==='facile');
const levels=bank.filter(q=>q.categoryId==='mathematiques');
const a=q=>({questionId:q.id,choixIndex:q.bonneReponse});
const bad=q=>({questionId:q.id,choixIndex:(q.bonneReponse+1)%4});

test('survival starts with three lives, deducts wrong and timed out once, and tracks streaks',()=>{
  assert.equal(survivalStats(quiz,[]).lives,3);
  const answers=[a(quiz.questions[0]),a(quiz.questions[1]),bad(quiz.questions[2]),{questionId:quiz.questions[3].id,choixIndex:null},a(quiz.questions[4])];
  const stats=survivalStats(quiz,answers);
  assert.deepEqual(stats,{correct:3,wrong:1,unanswered:1,lives:1,streak:1,bestStreak:2});
  assert.equal(survivalStats(quiz,[bad(quiz.questions[0]),bad(quiz.questions[0])]).lives,2);
});

test('sleeping tab catches up exactly three expired questions and finishes once',()=>{
  const state=resolveSurvivalTimeouts(quiz,0,[],15000,100000);
  assert.equal(state.finished,true); assert.equal(state.index,2); assert.equal(state.endedAt,45000);
  assert.equal(state.answers.length,3); assert.equal(survivalStats(quiz,state.answers).lives,0);
  assert.equal(new Set(state.answers.map(x=>x.questionId)).size,3);
  const unchanged=resolveSurvivalTimeouts(quiz,state.index,state.answers,null,200000);
  assert.equal(unchanged.answers.length,3);
});

test('correct answers and expiration preserve chronological deadlines and stop at exhaustion',()=>{
  const custom={...quiz,questions:quiz.questions.slice(0,2)};
  const first=resolveSurvivalTimeouts(custom,0,[],15000,15000);
  assert.equal(first.index,1); assert.equal(first.questionDeadline,30000); assert.equal(first.finished,false);
  const done=resolveSurvivalTimeouts(custom,first.index,first.answers,first.questionDeadline,30000);
  assert.equal(done.finished,true); assert.equal(done.answers.length,2); assert.equal(survivalStats(custom,done.answers).lives,1);
});

test('predefined pool advances easy, medium and hard, uses generators and never repeats',()=>{
  for (let seed=0; seed<20; seed++) {
    const gen=Object.fromEntries(levels.map(q=>[q.difficulte,generateSessionQuestions('mathematiques',q.difficulte,seed,q.questions.map(questionContentKey))]));
    const session=makeSurvivalQuiz(quiz,levels,gen,seededRandom(seed));
    assert.equal(session.questions.slice(0,5).every(q=>q.niveau==='facile'),true);
    assert.equal(session.questions.slice(5,10).every(q=>q.niveau==='moyen'),true);
    assert.equal(session.questions.slice(10).every(q=>q.niveau==='difficile'),true);
    assert.ok(session.questions.some(q=>q.id.startsWith('generated-')));
    assert.equal(new Set(session.questions.map(q=>q.id)).size,session.questions.length);
    assert.equal(new Set(session.questions.map(questionContentKey)).size,session.questions.length);
    assert.ok(session.questions.length<=44 && session.questions.length>=30);
  }
});

test('custom quizzes exhaust their own questions and keep their existing difficulty',()=>{
  const custom={...quiz,id:'custom',difficulte:'moyen',questions:quiz.questions.slice(0,17)};
  const session=makeSurvivalQuiz(custom,[],{},seededRandom(22));
  assert.equal(session.questions.length,17);
  assert.ok(session.questions.every(q=>q.niveau==='moyen'));
  assert.deepEqual(new Set(session.questions.map(q=>q.id)),new Set(custom.questions.map(q=>q.id)));
});

test('short survival results persist and leaderboard stays separate from older modes',()=>{
  const short={...quiz,questions:quiz.questions.slice(0,3).map(q=>({...q,niveau:'facile'}))};
  const responses=short.questions.map(bad); const stats=survivalStats(short,responses);
  const result={id:'survival',mode:'survie',quizId:short.id,quiz:short,pseudo:'A',score:0,total:3,date:'2026-01-01T10:01:00Z',debut:'2026-01-01T10:00:00Z',reponses:responses,chronoGlobal:false,tempsGlobalExpire:false,penalite:0,survie:{correct:stats.correct,wrong:stats.wrong,unanswered:stats.unanswered,lives:stats.lives,bestStreak:stats.bestStreak,durationMs:60000,maxDifficulty:'facile'}};
  assert.equal(isQuiz(short),false); assert.equal(isResult(result),true);
  const data=addResult({quizzes:[],history:[],rankings:[]},result);
  assert.equal(rankEntries(data.rankings,short.id).length,0);
  assert.equal(rankEntries(data.rankings,short.id,'survie').length,1);
  assert.deepEqual(parseStoredData(JSON.stringify(data)),data);
  assert.deepEqual(addResult(data,result),data);
  assert.equal(isResult({...result,survie:{...result.survie,lives:1}}),false);
});

test('all six predefined categories have a finite progressive pool across seeds',()=>{
  const categories=['mathematiques','informatique','sciences','logique','culture-generale','langues'];
  for (const id of categories) for (let seed=0; seed<20; seed++) {
    const group=bank.filter(q=>q.categoryId===id);
    const generated={};
    if (['mathematiques','informatique','sciences','logique'].includes(id)) for (const q of group) generated[q.difficulte]=generateSessionQuestions(id,q.difficulte,seed,q.questions.map(questionContentKey));
    const session=makeSurvivalQuiz(group[0],group,generated,seededRandom(seed));
    assert.equal(session.questions.length, generated.difficile ? 44 : 40, `${id}/${seed}`);
    assert.ok(session.questions.slice(0,5).every(q=>q.niveau==='facile'));
    assert.ok(session.questions.slice(5,10).every(q=>q.niveau==='moyen'));
    assert.ok(session.questions.slice(10).every(q=>q.niveau==='difficile'));
    assert.equal(new Set(session.questions.map(questionContentKey)).size,session.questions.length);
  }
});

test('survival ranking coexists with legacy and exam rankings for the same quiz',()=>{
  const short={...quiz,questions:quiz.questions.slice(0,3).map(q=>({...q,niveau:'facile'}))};
  const responses=[a(short.questions[0]),bad(short.questions[1]),bad(short.questions[2])];
  const stats=survivalStats(short,responses);
  const survival={id:'s',mode:'survie',quizId:quiz.id,quiz:short,pseudo:'S',score:1,total:3,date:'2026-01-01T10:01:00Z',debut:'2026-01-01T10:00:00Z',reponses:responses,chronoGlobal:false,tempsGlobalExpire:false,penalite:0,survie:{correct:stats.correct,wrong:stats.wrong,unanswered:stats.unanswered,lives:stats.lives,bestStreak:stats.bestStreak,durationMs:60000,maxDifficulty:'facile'}};
  const oldQuiz={...quiz,questions:quiz.questions.slice(0,5)};
  const old={id:'old',quizId:quiz.id,quiz:oldQuiz,pseudo:'O',score:5,total:5,date:'2026-01-01T10:01:00Z',debut:'2026-01-01T10:00:00Z',reponses:oldQuiz.questions.map(a),chronoGlobal:false,tempsGlobalExpire:false,penalite:0};
  const exam={...old,id:'exam',mode:'examen',chronoGlobal:true};
  let data={quizzes:[],history:[],rankings:[]};
  for(const result of [old,exam,survival]) data=addResult(data,result);
  const restored=parseStoredData(JSON.stringify(data));
  assert.deepEqual(rankEntries(restored.rankings,quiz.id).map(x=>x.id),['old']);
  assert.deepEqual(rankEntries(restored.rankings,quiz.id,'examen').map(x=>x.id),['exam']);
  assert.deepEqual(rankEntries(restored.rankings,quiz.id,'survie').map(x=>x.id),['s']);
});

test('survival statistics agree with the central mode rules', async()=>{
  const {summarizeMode}=await import('../src/app/core/game-modes.ts');
  const replies=[a(quiz.questions[0]),bad(quiz.questions[1]),a(quiz.questions[2]),{questionId:quiz.questions[3].id,choixIndex:null},a(quiz.questions[4])];
  const actual=survivalStats(quiz,replies), config=summarizeMode('survie',quiz,replies);
  assert.equal(actual.correct,config.correct); assert.equal(actual.wrong,config.wrong);
  assert.equal(actual.unanswered,config.unanswered); assert.equal(actual.lives,config.lives);
  assert.equal(actual.streak,config.currentStreak); assert.equal(actual.bestStreak,config.bestStreak);
});
