'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const run = (...args) => spawnSync(process.execPath, [path.join(__dirname,'../check.js'), ...args], {encoding:'utf8'});
function folder(t) {
  const dir = fs.mkdtempSync(path.join(__dirname, '.files-'));
  t.after(() => fs.rmSync(dir,{recursive:true, force:true}));
  return dir;
}
test('CLI scans nested HTML, unknown and warnings succeed, unrelated files ignored', t => {
  const dir = folder(t);
  fs.mkdirSync(path.join(dir, 'sub'));
  fs.writeFileSync(path.join(dir,'empty.html'), '<p ai-model=m>Test</p>');
  fs.writeFileSync(path.join(dir,'no.txt'), '<p ai-disclosure=wrong>');
  fs.writeFileSync(path.join(dir,'sub','x.HTM'), '<meta name=ai-disclosure content=human-only><p ai-disclosure=ai-assisted ai-provider=A>');
  const r = run(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout,/empty\.html.*unknown/);
  assert.match(r.stdout,/warning.*metadata/i);
  assert.match(r.stdout,/x\.HTM.*human-only/);
  assert.match(r.stdout,/ai-assisted.*ai-provider/);
  assert.doesNotMatch(r.stdout,/no\.txt/);
});
test('CLI reports all bad files and line numbers, without terminal control characters', t => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir,'a.html'), '<p>Test</p>\n<section ai-disclosure="\x1b[31mwrong\u202e">Test</section>');
  fs.writeFileSync(path.join(dir,'b.html'), '<meta name=ai-disclosure>');
  const r = run(dir);
  assert.equal(r.status,1);
  assert.match(r.stdout,/a\.html[\s\S]*L2.*invalid-value.*wrong/);
  assert.match(r.stdout,/b\.html[\s\S]*L1.*invalid-content/);
  assert.doesNotMatch(r.stdout + r.stderr, /[\x1b\u202e]/);
});
test('CLI accepts a page default between </head> and <body>', t => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, 'a.html'), '<head><title>T</title></head>\n<meta name=ai-disclosure content=ai-assisted>\n<body><p>x</p>');
  const r = run(dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /page default: ai-assisted/);
  assert.match(r.stdout, /L3 <p>: ai-assisted from page/);
});
test('CLI distinguishes usage and missing paths from invalid values', t => {
  const dir = folder(t);
  assert.equal(run().status,2);
  assert.equal(run(path.join(dir,'missing')).status,2);
  assert.equal(run(dir).status,2);
});
