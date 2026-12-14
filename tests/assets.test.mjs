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
    for(const match of text.matchAll(/\bi\.t\('([^']+)'(?=\s*[,\)])/g)) for(const dictionary of dictionaries) assert.ok(Object.hasOwn(dictionary,match[1]),`${file}: ${match[1]}`);
  }
});
test('external component styles and templates exist', () => {
  for (const file of files.filter(file => file.endsWith('.component.ts'))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [, asset] of text.matchAll(/(?:styleUrl|templateUrl): '([^']+)'/g)) {
      assert.ok(fs.existsSync(path.resolve(path.dirname(file), asset)), `${file}: ${asset}`);
    }
  }
});
test('auth and workspace entry points use lazy routes and the legacy editor redirects to the guarded workspace', () => {
  const routes = read('src/app/app.routes.ts');
  for (const path of ['', 'login', 'register', 'forgot-password', 'reset-password', 'dashboard',
    'quizzes', 'quizzes/create', 'exams', 'students', 'results', 'history', 'catalogue', 'quiz/:id',
    'resultats/:id', 'historique']) {
    assert.match(routes, new RegExp("path: '" + path + "'[^}]+loadComponent:"));
  }
  assert.match(routes, /path: 'exam\/:id', loadChildren:/);
  assert.match(routes, /path: 'creer', redirectTo: 'professor\/quizzes\/create'/);
  assert.match(routes, /canActivateChild: \[roleGuard\('professor'\)\]/);
  assert.match(routes, /canActivateChild: \[roleGuard\('student'\)\]/);
  assert.ok(read('src/app/app.config.ts').includes('provideZonelessChangeDetection'));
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
