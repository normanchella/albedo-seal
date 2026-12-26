'use strict';
// Fixed, resource-free inputs shared by the Node tests and the Chromium probe.
// #probe marks the element whose ancestry matters, including text alternatives.
const cases = [];
function add(name, html, page = 'unknown', value = page, codes = []) {
  cases.push({ name, html, page, value, codes });
}
const meta = '<meta name=ai-disclosure content=ai-assisted>';
const tail = `${meta}\n<body><p id=probe>x</p>`;
add('meta after </head>', `<head><title>T</title></head>\n${tail}`, 'ai-assisted');
add('head-only elements after </head>', `<head ai-disclosure=human-only></head>
  <link rel=author><style></style><title id=probe>T</title>${meta}<body>`, 'ai-assisted', 'human-only');
for (const start of ['<body>', 'text', '<noscript></noscript>']) {
  add(`meta after </head> and ${start}`, `<head></head>${start}${meta}<p id=probe>x</p>`,
    'unknown', 'unknown', ['outside-head']);
}
for (const comment of ['<!-->', '<!--->', '<!-- <meta name=ai-disclosure content=human-only> --!>']) {
  add(`read past ${comment}`, `${comment}\n${tail}<!--later-->`, 'ai-assisted');
}
add('an ordinary > does not end a comment', `<!-- text > ${meta} --><p id=probe>x</p>`);
add('opening dashes are not closing dashes', `<!--!>${meta}--><p id=probe>x</p>`);

const local = 'ai-disclosure=human-only';
for (const first of ['caption', 'colgroup']) {
  const open = `<table><${first} ${local}>${first === 'caption' ? 'Cap' : '<col>'}`;
  for (const next of ['tr', 'thead', 'tbody', 'tfoot', 'td', 'th', 'colgroup', 'caption']) {
    add(`${next} closes ${first}`, `${open}<${next} id=probe title=X></table>`);
  }
  add(`cell after ${first}`, `${open}<tr><td id=probe>x</table>`);
}
add('col closes caption', `<table><caption ${local}>Cap<col id=probe title=X></table>`);
add('col stays in colgroup', `<table><colgroup ${local}><col id=probe title=X></table>`, 'unknown', 'human-only');
add('nested table stays in caption', `<table><caption ${local}><table><tr><td id=probe>x</table></table>`, 'unknown', 'human-only');
add('table default survives caption', `<table ai-disclosure=ai-assisted><caption ${local}>Cap<tr><td id=probe>x</table>`, 'unknown', 'ai-assisted');
for (const first of ['rt', 'rp']) {
  for (const next of ['rt', 'rp']) {
    add(`${next} closes ${first}`, `<ruby>漢<${first} ${local}>kan<${next} id=probe>ji</ruby>`);
  }
}
add('nested ruby stays in rt', `<ruby>A<rt ${local}><ruby>B<rt id=probe>C</ruby></ruby>`, 'unknown', 'human-only');
for (const next of ['listing', 'xmp', 'plaintext']) {
  add(`${next} closes p`, `<p ${local}>a<${next} id=probe>x`);
}
for (const end of ['</body>', '</html>', '</br>']) {
  add(`${end} after </head> starts the body`, `<head></head>${end}${meta}<p id=probe>x</p>`,
    'unknown', 'unknown', ['outside-head']);
}
for (const next of ['center', 'dir', 'summary']) {
  add(`${next} closes p`, `<p ${local}>a<${next} id=probe>x`);
}
for (const first of ['rt', 'rp', 'rb', 'rtc']) {
  for (const next of ['rb', 'rtc']) {
    add(`${next} closes ${first}`, `<ruby>A<${first} ${local}>b<${next} id=probe>c</ruby>`);
  }
}
for (const next of ['rt', 'rp']) {
  add(`${next} closes rb`, `<ruby>A<rb ${local}>b<${next} id=probe>c</ruby>`);
}
add('rt stays inside rtc', `<ruby>A<rtc ${local}><rt id=probe>c</ruby>`, 'unknown', 'human-only');
add('rtc closes an rt and its rtc', `<ruby>A<rtc ${local}><rt>b<rtc id=probe>c</ruby>`);
module.exports = cases;
