// A source reader, not a renderer. Nothing parsed here becomes a DOM node.
(function () {
  'use strict';
  const commonJS = typeof module === 'object' && module.exports;
  const core = commonJS ? require('./albedo.js') : globalThis.AlbedoSeal;
  const { disclosure, fields } = core;
  const words = text => new Set(text.split(' '));
  const empty = words('area base basefont bgsound br col embed frame hr img input keygen link meta param source track wbr');
  const headTags = words('base basefont bgsound link meta noframes noscript script style template title');
  const rawTags = words('iframe noembed noframes noscript script style title textarea xmp plaintext');
  const regions = words('main section article aside nav header footer figure figcaption blockquote p');
  const shadowHosts = words('article aside blockquote body div footer h1 h2 h3 h4 h5 h6 header main nav p section span');
  const space = /[\t\n\f ]/;
  const limit = 4 * 1024 * 1024;
  const named = new Map(Object.entries({amp:'&', AMP:'&', quot:'"', QUOT:'"', apos:"'", lt:'<', LT:'<',
    gt:'>', GT:'>', nbsp:'\u00a0', Tab:'\t', NewLine:'\n', colon:':', sol:'/', num:'#', percnt:'%'}));
  function decode(s) {
    return s.replace(/&#(x[\da-f]+|\d+);?|&([a-z]+);/gi, (whole, digits, key) => {
      if (!digits) return named.get(key) ?? whole;
      const n = /^x/i.test(digits) ? parseInt(digits.slice(1), 16) : Number(digits);
      return n && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '\ufffd';
    });
  }

  // A single forward cursor. In particular '>' inside a quoted value does
  // not end the tag, and a tag-shaped string in a script is not markup.
  function* tokens(html) {
    let i = 0, line = 1, counted = 0;
    const name = /<\/?([a-zA-Z][^\t\n\f />]*)/y;
    const key = /[^\t\n\f />=]+/y;
    const unquoted = /[^\t\n\f >]+/y;
    function take(pattern) {
      pattern.lastIndex = i;
      const m = pattern.exec(html);
      if (m) i = pattern.lastIndex;
      return m;
    }
    function until(delimiter) {
      const end = html.indexOf(delimiter, i);
      const text = html.slice(i, end < 0 ? html.length : end);
      i = end < 0 ? html.length : end + delimiter.length;
      return text;
    }
    while (i < html.length) {
      if (html[i] !== '<') {
        const end = html.indexOf('<', i);
        const text = html.slice(i, end < 0 ? html.length : end);
        i += text.length;
        if (/[^\t\n\f ]/.test(text)) yield {text:true};
        continue;
      }
      if (html.startsWith('<!--', i)) {
        i += 4;
        // Abrupt empty endings (<!--> and <!--->) only count here.
        // Otherwise scan forward to the first --> or --!>, or EOF.
        if (!take(/-?>/y) && !take(/--!?>/g)) i = html.length;
        continue;
      }
      if (html[i + 1] === '!' || html[i + 1] === '?') {
        until('>');
        continue;
      }
      const start = i;
      const match = take(name);
      if (!match) { i++; yield {text:true}; continue; }
      while (counted < start) if (html[counted++] === '\n') line++;
      const tag = match[1].toLowerCase();
      const closing = html[start + 1] === '/';
      const attrs = Object.create(null);
      while (i < html.length && html[i] !== '>') {
        const attr = take(key);
        if (!attr) { i++; continue; }
        const k = attr[0].toLowerCase();
        while (space.test(html[i])) i++;
        let value = '';
        if (html[i] === '=') {
          i++;
          while (space.test(html[i])) i++;
          const quote = html[i];
          if (quote === '"' || quote === "'") { i++; value = until(quote); }
          else value = take(unquoted)?.[0] ?? '';
        }
        if (!(k in attrs)) attrs[k] = decode(value);
      }
      if (i >= html.length) break;
      i++;
      yield { tag, closing, line, attrs, getAttribute: k => attrs[k] ?? null };
      if (!closing && rawTags.has(tag)) {
        const end = new RegExp(`</${tag}(?=[\\t\\n\\f />])`, 'ig');
        end.lastIndex = i;
        const found = tag !== 'plaintext' && end.exec(html);
        if (['title','textarea','xmp','plaintext'].includes(tag)) yield {text:true};
        i = found ? found.index : html.length;
      }
    }
  }

  const blocks = words('address article aside blockquote center details dialog dir div dl dt dd fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr li listing main menu nav ol p plaintext pre search section summary table ul xmp');
  const tableParts = words('caption col colgroup thead tbody tfoot tr td th');
  const optional = new Map([
    ['li', [/^li$/, /^(ol|ul|menu)$/]], ['dt dd', [/^(dt|dd)$/, /^dl$/]],
    ['rt rp', [/^(rt|rp|rb)$/, /^ruby$/]], ['rb rtc', [/^(rt|rp|rb)$/, /^ruby$/]],
    ['td th', [/^(td|th)$/, /^(tr|table)$/]], ['tr', [/^tr$/, /^table$/]],
    ['thead tbody tfoot', [/^(thead|tbody|tfoot)$/, /^table$/]],
    ['option', [/^option$/, /^(select|datalist)$/]], ['optgroup', [/^optgroup$/, /^select$/]]
  ].flatMap(([names, rule]) => names.split(' ').map(name => [name, rule])));

  // Parent links let an early <html> inherit a later declaration in <head>.
  function tree(html) {
    const nodes = [], stack = [];
    let mode = 'head';
    function startBody() {
      mode = 'body';
      if (stack.at(-1)?.tag === 'head') stack.pop();
    }
    function close(matches, boundary) {
      for (let j = stack.length - 1; j >= 0; j--) {
        const name = stack[j].tag;
        if (matches(name)) { stack.length = j; return; }
        if (name === 'template' || boundary?.test(name)) break;
      }
    }
    for (const el of tokens(html)) {
      const top = stack.at(-1);
      const detached = Boolean(top?.detached || (top?.tag === 'template' && !top.shadow));
      if (el.text) {
        if (!detached && !rawTags.has(top?.tag)) startBody();
        if (top && top.tag !== 'template' && top.tag !== 'head') top.hasText = true;
        continue;
      }
      const {tag} = el;
      if (el.closing) {
        // Until body content starts, browsers insert late metadata back
        // into the head. Keep its parent link for those elements too.
        if (!detached && tag === 'head' && mode === 'head') mode = 'after-head';
        else {
          // These three end tags start the body if it has not started yet.
          if (!detached && mode !== 'body' && /^(body|html|br)$/.test(tag)) startBody();
          close(name => name === tag);
        }
        continue;
      }
      if (!detached && mode !== 'body' && tag !== 'html' && tag !== 'head' &&
          (!headTags.has(tag) || (mode === 'after-head' && tag === 'noscript'))) startBody();
      if (blocks.has(tag)) close(name => name === 'p', /^(table|td|th|button)$/);
      // Stop at the nearest table: a nested table may belong to a caption.
      if (tableParts.has(tag)) {
        close(name => name === 'caption' || (name === 'colgroup' && tag !== 'col'), /^table$/);
      }
      // A new rb or rtc also ends an open rtc and everything inside it.
      if (tag === 'rb' || tag === 'rtc') close(name => name === 'rtc', /^ruby$/);
      if (optional.has(tag)) {
        const [targets, boundary] = optional.get(tag);
        close(name => targets.test(name), boundary);
      }
      el.detached = detached;
      if (stack.at(-1)?.tag !== 'template') el.parent = stack.at(-1);
      // A declarative shadow root is a boundary like template content,
      // but its children can still be connected to the document.
      const host = el.parent;
      if (tag === 'template' && host && !host.hasRoot && !detached &&
          (shadowHosts.has(host.tag) || host.tag.includes('-')) &&
          /^(open|closed)$/i.test(el.attrs.shadowrootmode)) {
        el.shadow = host.hasRoot = true;
      }
      el.inShadow = Boolean(top?.shadow || top?.inShadow);
      el.inHead = mode !== 'body' && !detached;
      el.meta = !detached && !el.inShadow && tag === 'meta' && core.matches(el);
      if (stack.length >= 1024) throw new RangeError('Nesting depth exceeds 1,024.');
      if (nodes.length >= 50000) throw new RangeError('Element limit exceeded (50,000).');
      nodes.push(el);
      if (!empty.has(tag)) stack.push(el);
    }
    return nodes;
  }

  function read(html) {
    if (html.length > limit) throw new RangeError('Source exceeds the 4 Mi character limit.');
    const nodes = tree(html.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
    const meta = nodes.find(e => e.meta && e.inHead);
    const base = core.defaults(meta);
    const rows = [], problems = [];
    let seen = false;
    for (const el of nodes) {
      if (el.shadow) continue;
      const {tag, line, attrs, detached} = el;
      const index = rows.length + 1;
      el.state = core.cascade(el.parent?.state ?? (detached ? null : base), el, index);
      const value = el.meta ? core.defaults(el).value : el.state.value;
      const context = {meta: el.meta, inHead: el.inHead, duplicate: seen};
      for (const issue of core.validate(el, value, context)) problems.push({line, tag, ...issue});
      if (el.meta) seen = true;
      const local = Object.fromEntries(fields.filter(k => k in attrs).map(k => [k, attrs[k]]));
      const text = el.hasText || ['alt','title','aria-label','placeholder'].some(k => attrs[k]);
      if (regions.has(tag) || text || disclosure in attrs || (!el.meta && Object.keys(local).length)) {
        rows.push({index, tag, line, detached, id: attrs.id, declared: attrs[disclosure], local, ...core.visible(el.state)});
      }
    }
    return {page:{line:meta?.line, ...core.visible(base)}, rows, problems};
  }

  // Bound repeated inherited fields and make control characters visible.
  function display(text) {
    const short = text.length > 240 ? text.slice(0, 240) + '…' : text;
    return short.replace(/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/g,
      c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  }
  function origin(row) {
    return `#${row.index} · L${row.line} <${display(row.tag)}>${row.id ? ' #' + display(row.id) : ''}${row.detached ? ' (template)' : ''}`;
  }
  function describe(row) {
    const parts = [];
    if (row.index) {
      if (row.source === row.index) parts.push('declared here');
      else if (row.source) parts.push(row.source === 'page' ? 'from page' : `from #${row.source}`);
      else parts.push('no applicable declaration');
    }
    for (const key of fields) {
      if (row.metadata[key]) parts.push(`${key}: ${display(row.metadata[key])}`);
      else if (row.local?.[key] === '') parts.push(`${key} cleared`);
    }
    return parts.join(' · ');
  }
  function problem({line,tag,severity,code,message,raw}) {
    const detail = raw == null ? '' : ` ${JSON.stringify(display(raw))}`;
    return `L${line} <${display(tag)}> ${severity} [${code}] ${message}${detail}`;
  }
  Object.assign(commonJS ? module.exports : core, { read, limit, display, describe, problem, origin });
})();
