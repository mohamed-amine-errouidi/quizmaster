import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const read = file => fs.readFileSync(new URL(file, root), 'utf8');
const walk = dir => fs.readdirSync(dir, {withFileTypes:true}).flatMap(entry => entry.isDirectory() ? walk(path.join(dir,entry.name)) : [path.join(dir,entry.name)]);
const files=walk(fileURLToPath(new URL('../src/app',import.meta.url)));
const dictionaries=['fr','en','ar'].map(lang=>JSON.parse(read(`src/assets/i18n/${lang}.json`)));
test('all interface languages have matching, nonempty translations and interpolation tokens',()=>{
  const keys=Object.keys(dictionaries[0]).sort();
  for(const dictionary of dictionaries) {
    assert.deepEqual(Object.keys(dictionary).sort(),keys);
    for(const key of keys) {
      assert.ok(dictionary[key].trim(),key);
      assert.deepEqual(dictionary[key].match(/\{\w+\}/g)?.sort()??[], dictionaries[0][key].match(/\{\w+\}/g)?.sort()??[],key);
    }
  }
});
test('every literal translation key used in source exists in all three dictionaries',()=>{
  for(const file of files.filter(f=>/\.(ts|html)$/.test(f))) {
    const text=fs.readFileSync(file,'utf8');
    for(const match of text.matchAll(/\bi\.t\('([^']+)'/g)) for(const dictionary of dictionaries) assert.ok(Object.hasOwn(dictionary,match[1]),`${file}: ${match[1]}`);
  }
});
test('every component has its own existing SCSS file and all external templates exist',()=>{
  const components=files.filter(f=>f.endsWith('.component.ts')); assert.equal(components.length,10);
  for(const file of components) {
    const text=fs.readFileSync(file,'utf8'); const scss=text.match(/styleUrl: '([^']+)'/);
    assert.ok(scss,file); assert.ok(fs.existsSync(path.resolve(path.dirname(file),scss[1])));
    const html=text.match(/templateUrl: '([^']+)'/); if(html) assert.ok(fs.existsSync(path.resolve(path.dirname(file),html[1])));
  }
});
test('all six required screens are lazy loaded and source has no backend integration',()=>{
  const routes=read('src/app/app.routes.ts'); assert.equal((routes.match(/loadComponent:/g)??[]).length,6);
  for(const route of ["path: ''","path: 'catalogue'","path: 'creer'","path: 'quiz/:id'","path: 'resultats/:id'","path: 'historique'"]) assert.ok(routes.includes(route));
  const config=read('src/app/app.config.ts'); assert.ok(config.includes('provideHttpClient'));
  const appFiles=files.filter(f=>/\.(ts|html)$/.test(f)).map(f=>fs.readFileSync(f,'utf8')).join('\n');
  assert.equal(/https?:\/\//.test(appFiles),false);
});

test('provided questions have unique ids and complete translated explanations', () => {
  const quizzes = JSON.parse(read('src/assets/quiz.json'));
  const ids = new Set();
  for (const quiz of quizzes) for (const q of quiz.questions) {
    assert.ok(!ids.has(q.id), `duplicate question id: ${q.id}`);
    ids.add(q.id);
    for (const lang of ['fr', 'en', 'ar']) assert.ok(q.explication?.[lang]?.trim(), `${q.id}: ${lang}`);
    assert.equal(new Set(q.choix.map(c => c.fr)).size, 4, q.id);
  }
});
