'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const seal = require('../albedo.js');

// A minimal tree for Node. The browser probe also exercises real DOM nodes.
function el(attrs = {}, parentElement = null) {
  return { nodeType: 1, parentElement, getAttribute: key => attrs[key] ?? null };
}
const meta = (content, more) => el({ name: 'AI-Disclosure', content, ...more });
const doc = (...tags) => ({ head: { querySelectorAll: () => tags } });

test('§4 first matching head meta wins, even with missing or invalid content', () => {
  const tag = meta('AI-aSSisted');
  const d = doc(meta('human-only', { name: 'ai-disclosure ' }), tag, meta('human-only'));
  assert.equal(seal.page(d).value, 'ai-assisted');
  for (const raw of [undefined, '', 'mixed']) {
    assert.equal(seal.page(doc(meta(raw), tag)).value, 'unknown');
  }
});

test('§5 changing ancestry, connection and page default take effect on the next read', () => {
  const tags = [meta('human-only')];
  const node = Object.assign(el({'ai-disclosure': 'bad'}), {
    ownerDocument: {head: {querySelectorAll: () => tags}}, isConnected: true
  });
  const text = { nodeType: 3, parentElement: node };
  assert.equal(seal.resolve(text).value, 'human-only');
  tags.unshift(meta('ai-assisted'));
  assert.equal(seal.resolve(node).value, 'ai-assisted');
  node.isConnected = false;
  assert.equal(seal.resolve(text).value, 'unknown');
  node.parentElement = el({'ai-disclosure':'ai-autonomous'});
  assert.equal(seal.resolve(text).value, 'ai-autonomous');
  assert.equal(seal.resolve({nodeType:3}).value, 'unknown');
});

test('§6 metadata crosses a human-only region, but does not apply to it', () => {
  const ownerDocument = doc(meta('invalid', {'ai-model':'m', 'ai-provider':'p', 'ai-prompt-url':'/a'}));
  const parent = Object.assign(el({'ai-disclosure':'human-only', 'ai-model':''}), {ownerDocument, isConnected:true});
  const child = Object.assign(el({'ai-disclosure':'AI-ASSISTED', 'ai-provider':'q'}, parent), {ownerDocument, isConnected:true});
  assert.deepEqual(seal.resolve(parent).metadata, {});
  assert.deepEqual(seal.resolve(child).metadata, {'ai-provider':'q', 'ai-prompt-url':'/a'});
  assert.deepEqual(seal.page(ownerDocument).metadata, {});
});

test('§3.2 compares the whole value, folding ASCII only', () => {
  for (const word of ['ai-assisted', 'ai-autonomous', 'human-only']) {
    assert.equal(seal.keyword(word.toUpperCase()), word);
  }
  for (const raw of [null, '', ' ai-assisted', 'ai-assisted\n', 'ai-assisted ',
    'aı-assisted', 'unknown', 'mixed', 'AI-generated', 'constructor']) {
    assert.equal(seal.keyword(raw), null, String(raw));
  }
});
