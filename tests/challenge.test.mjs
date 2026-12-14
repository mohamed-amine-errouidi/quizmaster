import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarizeMode } from '../src/app/core/game-modes.ts';
import { addResult, isResult, makeSessionQuiz, parseStoredData, rankEntries, resolveTimeouts } from '../src/app/core/quiz-logic.ts';
import { generateSessionQuestions, seededRandom } from '../src/app/core/question-generators.ts';
const bank=JSON.parse(readFileSync(new URL('../src/assets/quiz.json',import.meta.url),'utf8'));
const base=bank.find(q=>q.categoryId==='mathematiques');
const quiz=makeSessionQuiz(base,[],seededRandom(123),generateSessionQuestions('mathematiques',base.difficulte,123,[]));
const correct=q=>({questionId:q.id,choixIndex:q.bonneReponse,remainingMs:10000});
test('maximum, bonuses, duplicate answers and streak resets',()=>{
 const all=quiz.questions.map(correct), summary=summarizeMode('challenge',quiz,all);
 assert.equal(summary.score,2150); assert.equal(summary.speedBonus,1000); assert.equal(summary.streakBonus,150);
 assert.equal(summarizeMode('challenge',quiz,[all[0],all[0]]).score,200);
 const broken=[all[0],all[1],{questionId:quiz.questions[2].id,choixIndex:null,remainingMs:0},...all.slice(3,5)];
 assert.equal(summarizeMode('challenge',quiz,broken).streakBonus,0);
 assert.equal(summarizeMode('challenge',quiz,[{...all[0],remainingMs:5000}]).score,150);
});
test('ten second deadlines catch up and ignore duplicate timeout answers',()=>{
 const first=resolveTimeouts(quiz,0,[],10000,null,25000,10);
 assert.equal(first.index,2); assert.equal(first.questionDeadline,30000); assert.equal(first.answers.length,2);
 const end=resolveTimeouts(quiz,first.index,first.answers,first.questionDeadline,null,100000,10);
 assert.equal(end.finished,true); assert.equal(end.answers.length,10);
 assert.equal(summarizeMode('challenge',quiz,end.answers).score,0);
});
test('challenge results validate, roundtrip and rank independently',()=>{
 const answers=quiz.questions.map(correct);
 const result={id:'challenge-1',mode:'challenge',quizId:quiz.id,quiz,pseudo:'A',score:2150,total:10,date:'2026-01-01T10:01:00Z',debut:'2026-01-01T10:00:00Z',reponses:answers,chronoGlobal:false,tempsGlobalExpire:false,penalite:0};
 assert.equal(isResult(result),true); assert.equal(isResult({...result,score:2151}),false);
 let data=addResult({quizzes:[],history:[],rankings:[]},result); data=addResult(data,result);
 const restored=parseStoredData(JSON.stringify(data));
 assert.equal(restored.history.length,1); assert.equal(rankEntries(restored.rankings,quiz.id,'challenge').length,1); assert.equal(rankEntries(restored.rankings,quiz.id).length,0);
 assert.equal(quiz.questions.length,10); assert.equal(quiz.questions.filter(q=>!base.questions.some(b=>b.id===q.id)).length,4);
});
