import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addResult, isResult, parseStoredData, rankEntries } from '../src/app/core/quiz-logic.ts';
const quiz={...JSON.parse(readFileSync(new URL('../src/assets/quiz.json',import.meta.url),'utf8'))[0]};
quiz.questions=quiz.questions.slice(0,5);
const answers=quiz.questions.map(q=>({questionId:q.id,choixIndex:q.bonneReponse}));
const make=(id,mode,global,score=5)=>({id,mode,quizId:quiz.id,quiz,pseudo:id,score,total:5,date:'2026-01-01T10:01:00Z',debut:'2026-01-01T10:00:00Z',reponses:answers,chronoGlobal:global,tempsGlobalExpire:false,penalite:0});
test('classic and legacy-global scores have independent top fives and survive reload',()=>{
 let data={quizzes:[],history:[],rankings:[]};
 for(let i=0;i<6;i++) { data=addResult(data,make(`c${i}`,'classique',false)); data=addResult(data,make(`h${i}`,'global-historique',true)); }
 assert.equal(isResult(make('c','classique',false)),true); assert.equal(isResult(make('h','global-historique',true)),true);
 assert.equal(isResult(make('bad','classique',true)),false); assert.equal(isResult(make('bad','global-historique',false)),false);
 const restored=parseStoredData(JSON.stringify(data));
 assert.equal(rankEntries(restored.rankings,quiz.id,'classique').length,5);
 assert.equal(rankEntries(restored.rankings,quiz.id,'global-historique').length,5);
 assert.ok(rankEntries(restored.rankings,quiz.id,'classique').every(x=>x.id.startsWith('c')));
 assert.ok(rankEntries(restored.rankings,quiz.id,'global-historique').every(x=>x.id.startsWith('h')));
});
test('old unmarked records retain their scores and are never assigned a guessed mode',()=>{
 const old=make('old',undefined,true); delete old.mode;
 const ranking={id:old.id,quizId:old.quizId,pseudo:old.pseudo,score:old.score,total:old.total,date:old.date,debut:old.debut};
 let data={quizzes:[],history:[old],rankings:[ranking]};
 data=addResult(data,make('classic','classique',false)); data=addResult(data,make('historical','global-historique',true));
 const restored=parseStoredData(JSON.stringify(data));
 assert.deepEqual(restored.history.find(x=>x.id==='old'),old);
 assert.deepEqual(rankEntries(restored.rankings,quiz.id),[ranking]);
 assert.equal(rankEntries(restored.rankings,quiz.id,'classique').some(x=>x.id==='old'),false);
 assert.equal(rankEntries(restored.rankings,quiz.id,'global-historique').some(x=>x.id==='old'),false);
});
