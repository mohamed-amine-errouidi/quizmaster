import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_MODES, modeLaunchSettings } from '../src/app/core/game-modes.ts';
const expected={
 classique:[false,false,false,false,false,false,true,300,15],
 entrainement:[true,false,false,false,false,false,false,300,15],
 examen:[false,true,false,false,false,true,false,600,15],
 survie:[false,false,true,false,false,false,true,300,15],
 challenge:[false,false,false,true,false,false,true,300,10],
 'chrono-global':[false,false,false,false,true,true,false,300,15],
};
test('each of the six selected modes starts its own timer and rules',()=>{
 assert.deepEqual(Object.keys(expected),Object.keys(GAME_MODES));
 for (const [mode,want] of Object.entries(expected)) {
  const s=modeLaunchSettings(mode);
  assert.equal(s.mode,mode);
  assert.deepEqual([s.training,s.exam,s.survival,s.challenge,s.chronoGlobal,s.global,s.timedQuestion,s.globalSeconds,s.questionSeconds],want,mode);
 }
});
test('legacy global option only affects classic mode',()=>{
 assert.equal(modeLaunchSettings('classique',true).global,true);
 for(const mode of Object.keys(expected).filter(m=>m!=='classique')) assert.deepEqual(modeLaunchSettings(mode,true),modeLaunchSettings(mode,false));
});
test('all six cards and translations are present and connect to selection and launch',()=>{
 const ts=readFileSync(new URL('../src/app/features/passage-quiz/passage-quiz.component.ts',import.meta.url),'utf8');
 const html=readFileSync(new URL('../src/app/features/passage-quiz/passage-quiz.component.html',import.meta.url),'utf8');
 for(const mode of Object.keys(expected)) assert.match(ts,new RegExp(`id:'${mode}'`));
 assert.match(html,/\(click\)="selectMode\(mode.id\)"/); assert.match(html,/\[attr.aria-pressed\]/);
 assert.match(ts,/modeLaunchSettings\(this.selectedMode\(\), this.globalMode.value\)/);
 const keys=[...ts.matchAll(/(?:title|description|duration|rules|points):'([^']+)'/g)].map(x=>x[1]);
 for(const lang of ['fr','en','ar']) { const dict=JSON.parse(readFileSync(new URL(`../src/assets/i18n/${lang}.json`,import.meta.url),'utf8')); for(const key of keys) assert.ok(dict[key],`${lang}: ${key}`); }
});
