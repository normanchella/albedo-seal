'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('../source.js');

// checks/browser.cjs verifies these page and target values against Chromium.
for (const {name, html, page, value, codes} of require('../checks/boundaries.cjs')) {
  test(name, () => {
    const result = read(html);
    const targets = result.rows.filter(row => row.id === 'probe');
    assert.deepEqual(targets.map(row => row.value), [value]);
    assert.equal(result.page.value, page);
    assert.deepEqual(result.problems.map(p => p.code), codes);
    if (value === 'unknown') assert.equal(targets[0].source, null);
  });
}
