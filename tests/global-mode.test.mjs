import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_MODES, summarizeMode } from '../src/app/core/game-modes.ts';
import { addResult, isResult, makeSessionQuiz, parseStoredData, rankEntries, resolveTimeouts } from '../src/app/core/quiz-logic.ts';
import { generateSessionQuestions, seededRandom } from '../src/app/core/question-generators.ts';
const bank = JSON.parse(readFileSync(new URL('../src/assets/quiz.json',import.meta.url),'utf8'));
const base = bank.find(q => q.categoryId === 'mathematiques');
const quiz = makeSessionQuiz(base, [], seededRandom(55), generateSessionQuestions('mathematiques', base.difficulte, 55, []));
const correct=q=>({questionId:q.id,choixIndex:q.bonneReponse});
const wrong=q=>({questionId:q.id,choixIndex:(q.bonneReponse+1)%4});
const result=(id,answers,score,mode='chrono-global')=>({id,quizId:quiz.id,quiz,pseudo:'A',score,total:quiz.questions.length,date:'2026-01-01T10:05:00Z',debut:'2026-01-01T10:00:00Z',reponses:answers,chronoGlobal:true,tempsGlobalExpire:true,penalite:0,...(mode ? {mode} : {})});
test('global rules use five minutes, no question timer, signed score and no double counting',()=>{
 assert.equal(GAME_MODES['chrono-global'].globalSeconds,300); assert.equal(GAME_MODES['chrono-global'].questionSeconds,null);
 const a=[correct(quiz.questions[0]),wrong(quiz.questions[1]),wrong(quiz.questions[1]),wrong(quiz.questions[2]),{questionId:quiz.questions[3].id,choixIndex:null}];
 const stats=summarizeMode('chrono-global',quiz,a); assert.equal(stats.score,-1); assert.equal(stats.correct,1); assert.equal(stats.wrong,2); assert.equal(stats.unanswered,1);
 assert.equal(quiz.questions.length,10); assert.equal(quiz.questions.filter(q=>!base.questions.some(b=>b.id===q.id)).length,4);
});
test('global expiration catches sleeping tab and completes unanswered questions once',()=>{
 const a=[wrong(quiz.questions[0])];
 const before=resolveTimeouts(quiz,1,a,null,300000,299999); assert.equal(before.finished,false);
 const expired=resolveTimeouts(quiz,1,a,null,300000,900000); assert.equal(expired.finished,true); assert.equal(expired.globalExpired,true);
 assert.equal(expired.answers.length,10); assert.equal(summarizeMode('chrono-global',quiz,expired.answers).score,-1);
 assert.equal(expired.answers.filter(a=>a.choixIndex===null).length,9);
});
test('negative results persist separately from legacy and reject corrupt scores',()=>{
 const a=quiz.questions.map(wrong), negative=result('new',a,-10);
 assert.equal(isResult(negative),true); assert.equal(isResult({...negative,score:0}),false);
 const oldAnswers=quiz.questions.map(correct), old={...result('old',oldAnswers,9,undefined),penalite:1}; delete old.mode;
 assert.equal(isResult(old),true);
 let data={quizzes:[],history:[],rankings:[]}; data=addResult(data,old); data=addResult(data,negative); data=addResult(data,negative);
 const reloaded=parseStoredData(JSON.stringify(data)); assert.equal(reloaded.history.length,2);
 assert.equal(rankEntries(reloaded.rankings,quiz.id)[0].score,9); assert.equal(rankEntries(reloaded.rankings,quiz.id,'chrono-global')[0].score,-10);
});
test('custom quiz retains its available questions',()=>{
 const custom={...base,id:'custom',questions:base.questions.slice(0,6)};
 assert.equal(makeSessionQuiz(custom,[],seededRandom(5)).questions.length,6);
});
