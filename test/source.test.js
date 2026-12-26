'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('../source.js');

test('hostile markup is data, including script strings, quoted > and comment decoys', () => {
  const fake = `<meta name=ai-disclosure content=human-only><p ai-disclosure=bad>`;
  const r = read(`<!--${fake}--><script>globalThis.sealExecuted = true; '${fake}'</script>
    <style>/* ${fake} */</style><title>${fake}</title>
    <link rel=preload href=https://example.invalid>
    <meta name=ai-disclosure content=AI-ASSISTED>
    <textarea>${fake}</textarea><iframe srcdoc="${fake}">${fake}</iframe>
    <img onerror="globalThis.sealExecuted = true" alt="${fake}" src='https://example.invalid'>
    <section id='><img src=x>' ai-model='</p><script>no()</script>'>X</section>`);
  assert.equal(globalThis.sealExecuted, undefined);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.rows.map(e=>e.tag), ['title','textarea','img','section']);
  assert.ok(r.rows.every(e => e.value === 'ai-assisted'));
  assert.equal(r.rows.at(-1).metadata['ai-model'], '</p><script>no()</script>');
});
test('template contents have no page or host fallback, even within head', () => {
  const r = read(`<head><template ai-disclosure=human-only><meta name=ai-disclosure content=ai-autonomous>
   <p>Detached</p><div ai-disclosure=ai-autonomous><p>Child</p></div></template>
   <meta name=ai-disclosure content=ai-assisted ai-provider=A></head><p>Attached</p>`);
  assert.equal(r.page.value, 'ai-assisted');
  assert.deepEqual(r.rows.filter(e=>e.tag==='p').map(e=>[e.value,e.metadata,e.detached]), [
    ['unknown',{},true],['ai-autonomous',{},true],['ai-assisted',{'ai-provider':'A'},false]
  ]);
  assert.deepEqual(r.problems, []);
});
test('common optional end tags stop a local override leaking to siblings', () => {
  const r = read(`<ul><li ai-disclosure=human-only>A<li>B</ul><p ai-disclosure=ai-assisted>First<p>Second<section>Next</section>`);
  assert.deepEqual(r.rows.map(e=>e.value), ['human-only','unknown','ai-assisted','unknown','unknown']);
});
test('references, normalised line breaks, case and text alternatives', () => {
  const r = read(`<!doctype html>\r\n<META name='AI&#45;DISCLOSURE' CONTENT='ai&#x2d;assisted' ai-provider='A &amp; B'>\r<main>
    <input placeholder=X><img alt=Y><button aria-label=Z></button><span title=T></span>
    <p ai-disclosure="human-only&#32;">Text</p></main>`);
  assert.equal(r.page.value, 'ai-assisted');
  assert.deepEqual(r.rows.map(e=>e.tag), ['main','input','img','button','span','p']);
  assert.ok(r.rows.every(e=>e.metadata['ai-provider']==='A & B'));
  assert.deepEqual(r.problems.map(p=>[p.line,p.raw]), [[5,'human-only ']]);
});
test('opening html and its descendants can override a later page default independently', () => {
  const r = read(`<html ai-disclosure=human-only><head><meta name=ai-disclosure content=ai-assisted ai-model=X></head>
    <body><main><aside ai-disclosure=ai-autonomous><p>Note</p></aside><p>Foot</p></main></body></html>`);
  assert.deepEqual(r.rows.map(e=>e.source), [1,1,3,3,1]);
  assert.equal(r.rows[3].metadata['ai-model'], 'X');
  assert.deepEqual(r.rows[4].metadata, {});
});
test('declared input and nesting limits reject rather than truncating a report', () => {
  assert.throws(() => read('<div>'.repeat(1025)), /depth/i);
  assert.throws(() => read('a'.repeat(4_194_305)), /limit/i);
  assert.throws(() => read('<br>'.repeat(50001)), /element limit/i);
});

test('a declarative shadow tree uses the page but not the host, light DOM still follows the host', () => {
  const r = read(`<meta name=ai-disclosure content=ai-assisted ai-provider=Page>
    <div ai-disclosure=human-only><template shadowrootmode=open>
      <meta name=ai-disclosure content=human-only><p>Shadow</p>
      <aside ai-disclosure=ai-autonomous><p>Override</p></aside>
    </template><p>Light</p></div>`);
  assert.deepEqual(r.rows.filter(e=>e.tag==='p').map(e=>[e.value,e.metadata,e.detached]), [
    ['ai-assisted',{'ai-provider':'Page'},false],['ai-autonomous',{'ai-provider':'Page'},false],['human-only',{},false]
  ]);
  assert.deepEqual(r.problems, []);
});
test('a normal template nested in a shadow tree still has no page fallback', () => {
  const r=read(`<meta name=ai-disclosure content=human-only><div><template shadowrootmode=CLOSED>
    <template><p>Detached</p></template><p>Shadow</p></template></div>`);
  assert.deepEqual(r.rows.map(e=>e.value), ['unknown','human-only']);
});
test('an ordinary template cannot attach a shadow tree to its disconnected parent', () => {
  const r=read(`<meta name=ai-disclosure content=human-only><template><div>
    <template shadowrootmode=open><p>Detached</p></template></div></template>`);
  assert.deepEqual(r.rows.map(e=>e.value), ['unknown']);
});
