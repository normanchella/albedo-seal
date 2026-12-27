'use strict';
// Optional browser integration probe. No server, driver package or debugging port.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(root, '.chrome-'));
const url = name => pathToFileURL(path.join(root, name)).href;
const chrome = spawn(process.env.CHROME || 'chromium', [
  '--headless','--use-mock-keychain','--disable-background-networking','--disable-sync','--disable-gpu',
  '--no-first-run','--no-default-browser-check','--disable-dev-shm-usage',
  '--host-resolver-rules=MAP * ~NOTFOUND','--remote-debugging-pipe',`--user-data-dir=${temp}/profile`,
  ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank'
], {stdio:['ignore','ignore','pipe','pipe','pipe'],env:{...process.env, HOME:temp,TMPDIR:temp}});
const pending = new Map(), requests = [], errors = [];
let buffer = '', seq = 0, sessionId, stderr = '';
chrome.stderr.on('data', b => { stderr = (stderr + b).slice(-1000); });
chrome.stdio[4].setEncoding('utf8').on('data', text => {
  const messages = (buffer + text).split('\0');
  buffer = messages.pop();
  for (const message of messages) {
    const {id, result, error, method, params} = JSON.parse(message);
    if (id && pending.has(id)) {
      pending.get(id)(result, error);
      pending.delete(id);
    }
    if (method === 'Network.requestWillBeSent') requests.push(params.request.url);
    if (method === 'Runtime.exceptionThrown' || method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(params);
  }
});
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve,reject) => {
    pending.set(id, (result,error) => error ? reject(Error(error.message)) : resolve(result));
    chrome.stdio[3].write(JSON.stringify({id,sessionId,method,params}) + '\0');
  });
}
async function evaluate(fn, ...args) {
  const expression = `(${fn})(...${JSON.stringify(args)})`;
  const {exceptionDetails, result} = await send('Runtime.evaluate',{expression, awaitPromise:true,returnByValue:true});
  assert.ok(!exceptionDetails, exceptionDetails?.exception?.description || exceptionDetails?.text);
  return result.value;
}
async function open(name) {
  const target = url(name);
  const result = await send('Page.navigate', {url:target});
  assert.ok(!result.errorText, `${name}: ${result.errorText}`);
  for (let n=0; n<150; n++) {
    if (await evaluate(href => location.href === href && document.readyState === 'complete',target)) return;
    await new Promise(r=>setTimeout(r,50));
  }
  throw Error('Page not ready: ' + name);
}
async function run() {
  const {targetId} = await send('Target.createTarget',{url:'about:blank'});
  ({sessionId} = await send('Target.attachToTarget',{targetId,flatten:true}));
  for (const domain of ['Page','Runtime','Network','Log']) await send(domain+'.enable');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await open('badge.html');
  const badge = () => evaluate(()=>document.querySelector('[role=status]')?.innerText || '');
  assert.match(await badge(), /Page default.*AI involved, with human review/i);
  const {nodes} = await send('Accessibility.getFullAXTree');
  const live = nodes.find(node => node.role.value === 'status' && !node.ignored);
  assert.ok(live?.properties.some(p=>p.name==='live' && p.value.value==='polite'));
  assert.ok(nodes.some(node=>node.role.value==='StaticText' && /with human review/i.test(node.name.value)));
  await evaluate(()=>document.querySelector('meta[name="ai-disclosure"]').content='AI-Assisted');
  assert.match(await badge(), /human review/i);
  assert.doesNotMatch(await badge(), /without/i);
  await evaluate(()=>document.querySelector('meta[name="ai-disclosure"]').content=' human-only');
  assert.match(await badge(), /unknown/i);
  assert.match(await badge(), /AI.*text/i);
  await evaluate(()=>document.querySelector('meta[name="ai-disclosure"]').content='human-only');
  assert.match(await badge(), /no generative AI/i);
  await evaluate(()=>document.querySelector('meta[name="ai-disclosure"]').remove());
  assert.match(await badge(), /unknown/i);
  const dom = await evaluate(()=>{
    const meta = document.createElement('meta');
    meta.name='AI-Disclosure'; meta.content='ai-assisted'; meta.setAttribute('ai-provider','Page');
    document.head.append(meta);
    const host=document.createElement('div');
    host.setAttribute('ai-disclosure','human-only');
    document.body.append(host);
    const root=host.attachShadow({mode:'open'});
    const slot=document.createElement('slot');
    slot.setAttribute('ai-disclosure','ai-autonomous');
    const child=document.createElement('p');
    child.append('Text'); root.append(slot,child); host.append('Slotted');
    const read = node => AlbedoSeal.resolve(node).value;
    const result = [read(host.firstChild),read(child.firstChild),AlbedoSeal.resolve(child).metadata['ai-provider']];
    host.remove(); result.push(read(child));
    const template=document.createElement('template');
    document.body.append(template); template.content.append(child); result.push(read(child));
    slot.append(child); host.append(slot); result.push(read(child));
    return result;
  });
  assert.deepEqual(dom,['human-only','ai-assisted','Page','unknown','unknown','ai-autonomous']);
  assert.deepEqual(errors, []);
  console.log('PASS: file badge, live changes, DOM text, slot, shadow root, detached and template');
  // Only these fixed test fixtures go through Chromium's HTML parser. The
  // checker itself never sends submitted text to a DOM parser.
  const fixtures = require('./boundaries.cjs');
  const observed = await evaluate(inputs => inputs.map(html => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const target = doc.getElementById('probe');
    if (!target) throw Error('Missing probe: ' + html);
    return [AlbedoSeal.page(doc).value, AlbedoSeal.resolve(target).value];
  }), fixtures.map(f => f.html));
  fixtures.forEach(({name, page, value}, i) => assert.deepEqual(observed[i], [page, value], name));
  console.log(`PASS: ${fixtures.length} source boundaries against the Chromium DOM`);
  await open('index.html');
  await evaluate(()=>document.querySelector('#example').click());
  const text = () => evaluate(()=>document.querySelector('#report').innerText);
  const status = () => evaluate(()=>document.querySelector('#status').innerText);
  assert.match(await text(), /human-only/);
  assert.match(await text(), /ai-assisted/);
  assert.match(await text(), /invalid-value/);
  assert.match(await status(), /1 error · 0 warnings/);
  await evaluate(()=>document.querySelector('#clear').click());
  assert.equal(await text(),'');
  const hostile = `<meta name=ai-disclosure content=ai-assisted ai-provider="<img src=x onerror=window.hit=1>" ai-prompt-url="https://example.invalid/method">
  <base href="https://example.invalid/"><link rel=stylesheet href=x><style>@import 'x';</style>
  <script>window.hit=1</script><iframe src="https://example.invalid/"></iframe>
  <img src=x onerror="window.hit=1"><svg onload="window.hit=1"></svg>
  <section id="attack" ai-disclosure=bad ai-model="${'x'.repeat(600)}">Body copy must not appear</section>`;
  const initial = requests.slice();
  const input = () => evaluate(()=>document.querySelector('#source').value);
  await evaluate(s=>{
    const area = document.querySelector('#source');
    area.focus(); area.value=s; area.dispatchEvent(new Event('input'));
    document.querySelector('#check').click();
  },hostile);
  const report = await text();
  assert.match(report,/invalid-value/);
  assert.match(report,/ai-assisted/);
  assert.match(report,/<img src=x/);
  assert.match(report,/ai-prompt-url/);
  assert.doesNotMatch(report,/Body copy/);
  for (const width of [320,390,768,1024,1440]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});
    const oversize = await evaluate(()=>[document.documentElement,...document.querySelectorAll('main,section,li,button,textarea')]
      .filter(e=>e.clientWidth && e.scrollWidth > e.clientWidth+1).map(e=>e.id||e.tagName));
    assert.deepEqual(oversize,[],`overflow at ${width}: ${oversize}`);
  }
  await evaluate(()=>document.querySelector('#clear').click());
  assert.equal(await input(),'');
  const drop = (s,name) => evaluate((s,name)=>{
    const dt=new DataTransfer(); dt.items.add(new File([s],name,{type:'text/html'}));
    return !document.querySelector('#source').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
  },s,name);
  assert.equal(await drop(hostile,'probe.html'),true);
  for(let n=0;n<40 && !await input();n++) await new Promise(r=>setTimeout(r,50));
  assert.equal(await input(),hostile);
  assert.equal(await text(),report);
  assert.ok(await evaluate(()=>document.querySelector('#example').hidden));
  assert.equal(await evaluate(()=>Boolean(window.hit || document.querySelector('#attack,body img,iframe,#report a,#report svg'))),false);
  assert.equal(await drop('wrong file','probe.txt'),true);
  assert.equal(await text(),'');
  assert.match(await status(),/html/i);
  await evaluate(()=>{
    const source = document.querySelector('#source');
    source.value = '<p>Text</p>'.repeat(52);
    source.dispatchEvent(new Event('input'));
    document.querySelector('#check').click();
  });
  assert.match(await status(),/52 elements/);
  assert.equal(await evaluate(()=>document.querySelectorAll('#report li').length),50);
  await evaluate(()=>document.querySelector('#report button').click());
  assert.equal(await evaluate(()=>document.querySelectorAll('#report li').length),52);
  assert.match(await text(),/Unknown/);
  await evaluate(()=>document.querySelector('#source').dispatchEvent(new Event('input')));
  assert.equal(await text(),'');
  assert.deepEqual(requests,initial);
  assert.ok(initial.every(u=>u.startsWith('file:')));
  assert.ok(initial.includes(url('checker.js')) && initial.includes(url('checker.css')));
  assert.deepEqual(errors,[]);
  console.log('PASS: example, clear, hostile text + file drop, rejected file, no injected nodes, errors or new requests; widths 320–1440');
}
const timer = setTimeout(()=>{ console.error('Timed out',stderr); process.exitCode=1; chrome.kill(); },45000);
chrome.on('close',()=>{
  clearTimeout(timer);
  if (pending.size) { console.error('Chromium exited early',stderr); process.exitCode=1; }
  fs.rmSync(temp,{force:true,recursive:true,maxRetries:3});
});
run().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>chrome.kill());
