'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('../source.js');
const codes = r => r.problems.map(p => p.code);

test('the page is not the html attribute and later matching tags never supply metadata', () => {
  const r = read(`<html ai-disclosure=human-only><head>
    <meta name=ai-disclosure content=AI-assisted ai-provider=A ai-prompt-url=/method>
    <meta name=ai-disclosure content=bad ai-model=M ai-provider=B></head>
    <article ai-disclosure=ai-autonomous ai-prompt-url=""><p>Child</p></article></html>`);
  assert.equal(r.page.value,'ai-assisted');
  assert.deepEqual(r.page.metadata,{'ai-provider':'A', 'ai-prompt-url':'/method'});
  assert.equal(r.rows[0].value,'human-only');
  assert.deepEqual(r.rows.at(-1).metadata,{'ai-provider':'A'});
  assert.deepEqual(codes(r),['duplicate-meta','invalid-content']);
});
test('a standalone body meta is not a page assertion', () => {
  const r=read('<p>Text</p><meta name=ai-disclosure content=human-only>');
  assert.equal(r.page.value,'unknown');
  assert.deepEqual(codes(r),['outside-head']);
});

test('missing meta content blocks a later default and body meta is out of place', () => {
  const r = read(`<HEAD><META name=AI-Disclosure ai-model=v1>
    <meta name=ai-disclosure content=human-only></head>
    <body><meta name=ai-disclosure content=ai-assisted><section ai-disclosure=AI-autonomous></section>`);
  assert.equal(r.page.value, 'unknown');
  assert.deepEqual(r.rows[0].metadata, {'ai-model':'v1'});
  assert.deepEqual(codes(r), ['invalid-content','duplicate-meta','duplicate-meta','outside-head']);
  assert.deepEqual(r.problems.map(p => p.line), [1,2,3,3]);
});
test('invalid and empty values report the original string, not a new assertion', () => {
  const r = read(`<meta name=ai-disclosure content=" ai-assisted"><main ai-disclosure=human-only>
    <p ai-disclosure>Empty</p><p ai-disclosure="mixed">Old</p><p ai-disclosure="ai-assisted ">Space</p>`);
  assert.deepEqual(r.problems.map(p => p.raw), [' ai-assisted','','mixed','ai-assisted ']);
  assert.ok(r.problems.every(p => p.severity === 'error'));
  assert.deepEqual(r.rows.slice(1).map(e=>[e.value,e.source]), Array(3).fill(['human-only',1]));
});
test('optional fields on unknown or human-only are masked; advice is not an error', () => {
  const r = read('<img alt="Text" ai-provider=Vendor><aside ai-disclosure=human-only ai-model=m>Note</aside>');
  assert.deepEqual(r.rows.map(e=>e.metadata), [{},{}]);
  assert.deepEqual(codes(r), ['ignored-metadata','ignored-metadata']);
  assert.ok(r.problems.every(p => p.severity === 'warning'));
});
test('methodology URLs: relative, absolute and empty clear; bad syntax is flagged locally', () => {
  for (const url of ['/methods#summary','../why','?test','https://example.com/path%20here','']) {
    const r = read(`<meta name=ai-disclosure content=ai-assisted ai-prompt-url="${url}"><p>Entry</p>`);
    assert.deepEqual(codes(r), []);
    assert.equal(r.rows[0].metadata['ai-prompt-url'], url || undefined);
  }
  for (const url of ['https://[', 'this is a prompt', ' ', 'https://', '/a%zz']) {
    const r = read(`<section ai-disclosure=ai-assisted ai-prompt-url="${url}"><p>Entry</p>`);
    assert.deepEqual(codes(r), ['invalid-url']);
    assert.equal(r.problems[0].severity, 'error');
  }
});
test('no aliases: data-, HTTP-like meta, unrelated names, absent declarations', () => {
  const r = read(`<meta http-equiv=ai-disclosure content=ai-assisted>
  <meta name=" ai-disclosure" content=human-only><section data-ai-disclosure=human-only></section>`);
  assert.equal(r.page.value, 'unknown');
  assert.equal(r.rows[0].value, 'unknown');
  assert.deepEqual(codes(r), []);
});
