(function (seal) {
  'use strict';
  const byId = id => document.getElementById(id);
  const source = byId('source'), report = byId('report'), status = byId('status');
  const file = byId('file');
  let revision = 0;

  // Only constant tag/class names. Values, URLs and diagnostic strings go
  // through textContent, never a markup, style or navigation API.
  function add(parent, tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
  }
  for (const value of seal.values) {
    add(byId('labels'), 'dt', value);
    add(byId('labels'), 'dd', seal.label(value));
  }

  function reset(message, failure = false) {
    revision++;
    report.replaceChildren();
    byId('example').hidden = Boolean(source.value);
    status.textContent = message;
    status.classList.toggle('failure', failure);
    byId('key').open = true;
  }

  function list(title, items, render) {
    add(report, 'h3', `${title} · ${items.length}`);
    const ul = add(report, 'ul');
    const more = add(report, 'button', `Show more ${title.toLowerCase()}`);
    let index = 0;
    function next() {
      const end = Math.min(index + 50, items.length);
      const first = index;
      for (; index < end; index++) render(add(ul, 'li'), items[index]);
      more.hidden = index === items.length;
      if (first) {
        const item = ul.children[first];
        item.tabIndex = -1;
        item.focus();
      }
    }
    more.addEventListener('click', next);
    next();
  }

  function show({page, rows, problems}) {
    const count = problems.filter(p => p.severity === 'error').length;
    const total = (n, name) => `${n} ${name}${n === 1 ? '' : 's'}`;
    status.textContent = [total(rows.length, 'element'), total(count, 'error'),
      total(problems.length - count, 'warning')].join(' · ');
    const panel = add(report, 'div', '', 'default');
    add(panel, 'strong', `Page default${page.line ? ` · L${page.line}` : ''}`);
    add(panel, 'p', page.value === 'unknown'
      ? `Unknown — ${page.line ? 'invalid first declaration' : 'not declared in the head'}`
      : `${page.value} — ${seal.label(page.value)}`);
    if (seal.describe(page)) add(panel, 'p', seal.describe(page), 'detail');
    if (problems.length) {
      list('Problems', problems, (li, issue) => add(li, 'p', seal.problem(issue), 'problem'));
    } else add(report, 'p', 'No disclosure problems found.');
    if (rows.length) {
      list('Sections and text', rows, (li, row) => {
        add(li, 'p', seal.origin(row), 'where');
        add(li, 'code', row.value);
        add(li, 'p', seal.describe(row), 'detail');
      });
    } else add(report, 'p', 'No section or text elements to list.');
    byId('key').open = false;
  }

  function check() {
    reset('');
    if (!source.value.trim()) {
      reset('Paste HTML or choose a file first.', true);
      source.focus();
      return;
    }
    try { show(seal.read(source.value)); }
    catch (err) { reset(`Cannot check this source. ${err.message}`, true); }
    byId('output-title').focus();
  }

  async function load(files) {
    reset('Reading file…');
    const ticket = revision;
    if (files.length !== 1 || !/\.html?$/i.test(files[0].name)) {
      reset('Choose one .html or .htm file.', true);
      return;
    }
    if (files[0].size > seal.limit) {
      reset('Choose a file no larger than 4 MiB.', true);
      return;
    }
    try {
      const html = await files[0].text();
      if (ticket !== revision) return;
      source.value = html;
      check();
    } catch {
      if (ticket === revision) reset('Could not read this file. Try pasting its source.', true);
    }
  }

  byId('check').addEventListener('click', check);
  byId('choose').addEventListener('click', () => file.click());
  file.addEventListener('change', () => { load(Array.from(file.files)); file.value = ''; });
  source.addEventListener('input', () => {
    reset(source.value ? 'Ready to check.' : 'Waiting for HTML.');
  });
  byId('clear').addEventListener('click', () => {
    source.value = '';
    reset('Waiting for HTML.');
    source.focus();
  });
  byId('example').addEventListener('click', () => {
    source.value = `<meta name="ai-disclosure" content="human-only">
<article id="report">
  <p>Report</p>
  <aside ai-disclosure="ai-assisted"
         ai-model="example-model" ai-provider="Example">
    <p ai-disclosure="mixed">Summary</p>
  </aside>
</article>`;
    check();
  });
  document.addEventListener('dragover', event => {
    event.preventDefault();
    document.body.classList.add('drag');
  });
  document.addEventListener('dragleave', event => {
    if (!event.relatedTarget) document.body.classList.remove('drag');
  });
  document.addEventListener('drop', event => {
    event.preventDefault();
    document.body.classList.remove('drag');
    load(Array.from(event.dataTransfer.files));
  });
})(globalThis.AlbedoSeal);
