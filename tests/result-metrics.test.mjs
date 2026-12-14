import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resultMetrics } from '../src/app/core/result-metrics.ts';
const bank=JSON.parse(readFileSync(new URL('../src/assets/quiz.json',import.meta.url),'utf8'));
const quiz={...bank[0],questions:bank[0].questions.slice(0,5)};
const a=quiz.questions.map((q,i)=>({questionId:q.id,choixIndex:i<2?q.bonneReponse:i<4?(q.bonneReponse+1)%4:null}));
const base={quiz,total:5,reponses:a,date:'2026-01-01T00:02:03.000Z',debut:'2026-01-01T00:00:00.000Z'};
test('success is based on answers and never on a mode-dependent score',()=>{
 for(const [mode,score] of [['challenge',1250],['chrono-global',-2],['examen',2],['survie',2],['entrainement',2],[undefined,1]]) {
  const s=resultMetrics({...base,mode,score}); assert.deepEqual(s,{correct:2,wrong:2,unanswered:1,percentage:40,durationSeconds:123});
 }
});
test('unanswered and saved dates work for incomplete and historical results',()=>{
 assert.deepEqual(resultMetrics({...base,reponses:[],date:'2025-12-31T23:59:00Z'}),{correct:0,wrong:0,unanswered:5,percentage:0,durationSeconds:0});
});
