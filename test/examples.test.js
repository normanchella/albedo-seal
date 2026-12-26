'use strict';
// Structural fixtures for examples 1–9, AI Content Disclosure for HTML,
// Final Community Group Report, 9 October 2026. Body copy replaced.
const test = require('node:test');
const assert = require('node:assert/strict');
const { read } = require('../source.js');
const fs = require('node:fs');
const path = require('node:path');
const input = path.join(__dirname,'../_inputs/w3c-ai-disclosure-cg-report-2026-10-09.md');
// If the local reference is present, run the same assertions on its exact
// fenced examples as well. The repository needs neither the file nor a fetch.
const originals = fs.existsSync(input) ? new Map(Array.from(
  fs.readFileSync(input,'utf8').matchAll(/^\[Example (\d+)\].*\r?\n\r?\n```\r?\n([\s\S]*?)\r?\n```/gm),
  ([,n,html]) => [Number(n),html]
)) : null;
const provider = 'Example Provider';
const models = (model, vendor = provider) => ({'ai-model': model, 'ai-provider': vendor});
const meta = value => `<meta name="ai-disclosure" content="${value}">`;
function example(n, html, pageValue, expected) {
  test(`Report example ${n}: ${pageValue} page default`, () => {
    if (originals) {
      assert.equal(originals.size,9);
      assert.ok(originals.has(n));
    }
    for (const source of originals ? [html,originals.get(n)] : [html]) {
      const {page, rows, problems} = read(source);
      assert.deepEqual(problems, []);
      assert.equal(page.value, pageValue);
      assert.deepEqual(rows.map(r => [r.tag,r.value,r.metadata]), expected);
    }
  });
}
example(1, meta('ai-assisted'), 'ai-assisted', []);
example(2, `${meta('human-only')}
<main><p>Report</p><section ai-disclosure="ai-autonomous">
<p>Summary</p><p ai-disclosure="human-only">Correction</p></section></main>`, 'human-only', [
  ['main','human-only',{}], ['p','human-only',{}], ['section','ai-autonomous',{}],
  ['p','ai-autonomous',{}], ['p','human-only',{}]
]);
example(3, `<meta name="ai-disclosure" content="ai-assisted"
 ai-model="example-model-v1" ai-provider="Example Provider">
<article><p>One</p><p ai-model="example-model-v2">Two</p><p ai-model="">Three</p></article>`, 'ai-assisted', [
  ['article','ai-assisted',models('example-model-v1')], ['p','ai-assisted',models('example-model-v1')],
  ['p','ai-assisted',models('example-model-v2')], ['p','ai-assisted',{'ai-provider':provider}]
]);
example(4, `<article ai-disclosure="human-only"><h1>Title</h1><p>Report</p></article>
<aside ai-disclosure="ai-assisted" ai-model="example-model-v2" ai-provider="Example Provider">
<h3>Summary</h3><ul><li>Item</li></ul></aside>`, 'unknown', [
  ...['article','h1','p'].map(tag => [tag,'human-only',{}]),
  ...['aside','h3','li'].map(tag => [tag,'ai-assisted',models('example-model-v2')])
]);
example(5, `${meta('ai-assisted')}<article ai-disclosure="ai-assisted"
 ai-model="example-model-v1" ai-provider="Example Provider"><h1>Trip</h1><p>Entry</p></article>`,
'ai-assisted', ['article','h1','p'].map(tag => [tag,'ai-assisted',models('example-model-v1')]));
example(6, `${meta('ai-autonomous')}<div ai-disclosure="ai-autonomous"
 ai-model="weather-llm-v2" ai-provider="WeatherCorp"><h2>Weather</h2><p>Forecast</p></div>`,
'ai-autonomous', ['div','h2','p'].map(tag => [tag,'ai-autonomous',models('weather-llm-v2','WeatherCorp')]));
example(7, `${meta('human-only')}<article ai-disclosure="human-only"><h1>Title</h1><p>Body</p></article>`,
'human-only', ['article','h1','p'].map(tag => [tag,'human-only',{}]));
for (const [number, aiDisclosure] of [[8,'ai-assisted'], [9,{
  level:'ai-assisted', tool:'Example Model', provider, description:'Editing',
  methodologyUrl:'https://example.com/ai-methodology'
}]]) {
  const json = JSON.stringify({'@context':'https://schema.org', '@type':'NewsArticle',
    headline:'Title', author:{'@type':'Person',name:'Author'}, aiDisclosure});
  example(number, `<script type="application/ld+json">${json}</script>`, 'unknown', []);
}
