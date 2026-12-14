import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addResult, completeAnswers, finalScore, GLOBAL_SECONDS, isQuiz, isResult, makeSessionQuiz, parseQuizzes, parseStoredData, QUESTION_SECONDS, rankEntries, remainingSeconds, resolveTimeouts, scoreQuiz } from '../src/app/core/quiz-logic.ts';
const quizzes = JSON.parse(readFileSync(new URL('../src/assets/quiz.json', import.meta.url), 'utf8'));
const quiz = {...quizzes[0], questions: quizzes[0].questions.slice(0, 5)};
const correct = quiz.questions.map(q => ({questionId:q.id, choixIndex:q.bonneReponse}));
const empty = () => ({quizzes:[],history:[],rankings:[]});
const result = (id='r1', score=5, start='2026-01-01T10:00:00Z') => ({id, quizId:quiz.id, quiz, pseudo:'Player', score, total:5, date:'2026-01-01T10:05:00Z', debut:start, reponses:correct, chronoGlobal:true, tempsGlobalExpire:false});

test('initial catalogue has valid quizzes, four choices and complete translations', () => {
  assert.deepEqual(parseQuizzes(quizzes), quizzes);
  for (const q of quizzes) {
    assert.ok(q.questions.length >= 5);
    for (const text of [q.titre,q.categorie,...q.questions.flatMap(p => [p.enonce,...p.choix])]) for (const lang of ['ar','en','fr']) assert.ok(text[lang]?.trim());
  }
});
test('correct answers earn one point; wrong and missing answers earn zero', () => {
  assert.equal(scoreQuiz(quiz,correct),5); assert.equal(scoreQuiz(quiz,[]),0);
  assert.equal(scoreQuiz(quiz,[correct[0],{questionId:quiz.questions[1].id,choixIndex:null},{questionId:quiz.questions[2].id,choixIndex:(quiz.questions[2].bonneReponse+1)%4}]),1);
});
test('completion fills every unanswered question with null and preserves submitted answers', () => {
  const answers=completeAnswers(quiz,[correct[0]]);
  assert.equal(answers.length,5); assert.deepEqual(answers[0],correct[0]); assert.ok(answers.slice(1).every(a=>a.choixIndex===null));
  assert.equal(scoreQuiz(quiz,answers),1);
});
test('leaderboard uses score descending then earliest start time and keeps only five per quiz', () => {
  const entries=[result('later',4,'2026-01-01T10:02:00Z'),result('earlier',4,'2026-01-01T10:01:00Z'),result('top',5),result('low',0),result('a',2),result('b',1),{...result('other',5),quizId:'other'}];
  const ranked=rankEntries(entries,quiz.id);
  assert.deepEqual(ranked.map(r=>r.id),['top','earlier','later','a','b']);
  assert.equal(rankEntries(entries,'other').length,1);
  assert.equal(entries.length,7);
});
test('history retains the last ten games; rankings survive history clearing and browser round trips', () => {
  let data=empty();
  for(let n=0;n<12;n++) data=addResult(data,result(String(n)));
  assert.equal(data.history.length,10); assert.equal(data.history[0].id,'11'); assert.equal(data.history[9].id,'2');
  assert.equal(data.rankings.length,5);
  assert.deepEqual(parseStoredData(JSON.stringify(data)),data);
  const cleared=parseStoredData(JSON.stringify({...data,history:[]}));
  assert.equal(cleared.history.length,0); assert.equal(cleared.rankings.length,5);
});
test('saving the same game twice does not duplicate history or leaderboard entries', () => {
  const saved=addResult(empty(),result()); assert.deepEqual(addResult(saved,result()),saved);
});
test('JSON import/export round-trip supports multilingual and single-language content', () => {
  const single=structuredClone(quiz); single.id='single'; single.titre='Single language'; single.categorie='Custom'; single.questions=single.questions.map(q=>({...q,enonce:q.enonce.en,choix:q.choix.map(c=>c.en)}));
  assert.ok(isQuiz(single)); assert.equal(parseQuizzes(single).length,1);
  assert.deepEqual(parseQuizzes(JSON.parse(JSON.stringify([quiz,single]))),[quiz,single]);
});
test('invalid imports are rejected atomically', () => {
  const badCases=[null,{},[],{...quiz,titre:'  '},{...quiz,questions:quiz.questions.slice(0,4)},{...quiz,questions:quiz.questions.map((q,i)=>i? q:{...q,choix:['a','b','c']})},{...quiz,questions:quiz.questions.map((q,i)=>i? q:{...q,bonneReponse:4})},{...quiz,questions:quiz.questions.map((q,i)=>i? q:{...q,bonneReponse:1.5})},{...quiz,titre:{en:'Only English'}},[quiz,quiz],[quiz,{}],{...quiz,questions:quiz.questions.map(q=>({...q,id:'same'}))}];
  for(const item of badCases) assert.throws(()=>parseQuizzes(item));
});
test('corrupt stored data and inconsistent saved scores are detected', () => {
  assert.deepEqual(parseStoredData(null),empty()); assert.throws(()=>parseStoredData('{broken'));
  assert.throws(()=>parseStoredData(JSON.stringify({...empty(),history:[{id:'bad'}]})));
  assert.ok(isResult(result())); assert.equal(isResult(result('bad',100)),false);
  assert.equal(isResult({...result(),reponses:[]}),false);
});
test('countdowns use real deadlines, never go negative, and have required durations', () => {
  assert.equal(QUESTION_SECONDS,15); assert.equal(GLOBAL_SECONDS,300);
  assert.equal(remainingSeconds(15000,0),15); assert.equal(remainingSeconds(15000,14999),1);
  assert.equal(remainingSeconds(15000,15000),0); assert.equal(remainingSeconds(15000,19000),0);
});
test('question timeout advances automatically and records zero points', () => {
  const state=resolveTimeouts(quiz,0,[],15000,300000,15000);
  assert.equal(state.index,1); assert.equal(state.questionDeadline,30000); assert.equal(state.finished,false);
  assert.deepEqual(state.answers,[{questionId:quiz.questions[0].id,choixIndex:null}]); assert.equal(scoreQuiz(quiz,state.answers),0);
});
test('nothing advances before the deadline, including a paused correction screen', () => {
  assert.equal(resolveTimeouts(quiz,0,[],15000,300000,14999).index,0);
  assert.equal(resolveTimeouts(quiz,0,[correct[0]],null,300000,50000).index,0);
});
test('returning to a background tab catches up all elapsed question deadlines', () => {
  const state=resolveTimeouts(quiz,0,[],15000,300000,46000);
  assert.equal(state.index,3); assert.equal(state.answers.length,3); assert.equal(state.questionDeadline,60000);
});
test('the final question timeout ends the quiz', () => {
  const state=resolveTimeouts(quiz,0,[],15000,300000,75000);
  assert.equal(state.finished,true); assert.equal(state.globalExpired,false); assert.equal(state.answers.length,5);
});
test('global timeout wins at its deadline even during correction and applies a one-point penalty', () => {
  const state=resolveTimeouts(quiz,0,[correct[0]],null,300000,300000);
  assert.equal(state.finished,true); assert.equal(state.globalExpired,true); assert.equal(state.answers.length,5); assert.equal(finalScore(quiz,state.answers,true),0);
  const simultaneous=resolveTimeouts(quiz,1,[correct[0]],300000,300000,300000);
  assert.equal(simultaneous.globalExpired,true); assert.equal(finalScore(quiz,simultaneous.answers,true),0);
});
test('global timer can be disabled while the per-question timer remains active', () => {
  const state=resolveTimeouts(quiz,0,[correct[0]],null,null,500000);
  assert.equal(state.finished,false); assert.equal(state.globalExpired,false);
  assert.equal(resolveTimeouts(quiz,0,[],15000,null,15000).index,1);
});

test('global penalty is bounded, persisted and used in ranking', () => {
  assert.equal(finalScore(quiz,correct,true),4);
  assert.equal(finalScore(quiz,correct,false),5);
  assert.equal(finalScore(quiz,[],true),0);
  const penalized={...result(),score:4,tempsGlobalExpire:true,penalite:1};
  assert.ok(isResult(penalized));
  assert.equal(isResult({...penalized,score:5}),false);
  const saved=addResult(empty(),penalized);
  assert.deepEqual(parseStoredData(JSON.stringify(saved)),saved);
  assert.equal(saved.rankings[0].score,4);
  assert.ok(isResult({...result(),tempsGlobalExpire:true}));
});

test('earlier final question timeout wins over a later global deadline after suspension', () => {
  const state = resolveTimeouts(quiz, 0, [], 15000, 300000, 400000);
  assert.equal(state.finished, true);
  assert.equal(state.globalExpired, false);
  assert.equal(state.answers.length, 5);
});

test('global deadline wins when it precedes a question timeout during suspension', () => {
  const state = resolveTimeouts(quiz, 0, [], 15000, 20000, 100000);
  assert.equal(state.globalExpired, true);
  assert.equal(state.index, 1);
  assert.equal(state.answers.length, 5);
});


test('session selection avoids recently played questions when possible and preserves answers', () => {
  const source = {...quiz, questions: Array.from({length: 30}, (_, i) => ({...quiz.questions[i % 5], id: `q${i}`}))};
  const recent = source.questions.slice(0, 10).map(q => q.id);
  const session = makeSessionQuiz(source, recent, () => 0.5);
  assert.equal(session.questions.length, 10);
  assert.ok(session.questions.every(q => !recent.includes(q.id)));
  for (const question of session.questions) {
    const original = source.questions.find(q => q.id === question.id);
    assert.deepEqual(question.choix[question.bonneReponse], original.choix[original.bonneReponse]);
  }
});

test('training results survive persistence without affecting competitive rankings', () => {
  const practice = {...result('practice'), mode:'entrainement', chronoGlobal:false};
  const data = addResult(empty(),practice);
  assert.equal(data.history.length,1);
  assert.equal(data.rankings.length,0);
  assert.deepEqual(parseStoredData(JSON.stringify(data)),data);
  assert.equal(isResult({...practice,chronoGlobal:true}),false);
});

test('exam results are retained and ranked separately from legacy games, even at timeout', () => {
  const legacy = result('legacy');
  const exam = {...result('exam'),mode:'examen',tempsGlobalExpire:true,penalite:0};
  let data = addResult(empty(),legacy);
  data = addResult(data,exam);
  assert.equal(isResult(exam),true);
  assert.equal(rankEntries(data.rankings,quiz.id).length,1);
  assert.equal(rankEntries(data.rankings,quiz.id,'examen').length,1);
  assert.deepEqual(parseStoredData(JSON.stringify(data)),data);
  assert.deepEqual(addResult(data,exam),data);
  assert.equal(resolveTimeouts(quiz,0,[],null,600000,600000).globalExpired,true);
});

test('automatic finish records the actual deadline after a suspended tab', () => {
  const finishedQuestions = resolveTimeouts(quiz, 0, [], 15000, null, 500000);
  assert.equal(finishedQuestions.endedAt, 75000);
  const finishedGlobal = resolveTimeouts(quiz, 0, [], null, 300000, 900000);
  assert.equal(finishedGlobal.endedAt, 300000);
  const earlier = resolveTimeouts(quiz, 0, [], 15000, 20000, 900000);
  assert.equal(earlier.endedAt, 20000);
  const tie = resolveTimeouts(quiz, 0, [], 15000, 15000, 900000);
  assert.equal(tie.endedAt, 15000); assert.equal(tie.globalExpired, true);
});
