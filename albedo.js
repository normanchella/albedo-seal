// Albedo Seal • MIT • shared by the live badge and the static reader.
(function () {
  'use strict';
  const labels = Object.freeze({
    'human-only': 'No generative AI involved',
    'ai-assisted': 'AI involved, with human review',
    'ai-autonomous': 'AI involved, without human review'
  });
  const values = Object.keys(labels);
  const lower = s => s.replace(/[A-Z]/g, c => c.toLowerCase());
  function keyword(raw) {
    const value = lower(raw ?? '');
    return values.includes(value) ? value : null;
  }

  const disclosure = 'ai-disclosure';
  const fields = Object.freeze(['ai-model', 'ai-provider', 'ai-prompt-url']);
  const matches = el => lower(el.getAttribute('name') ?? '') === disclosure;

  // Keep the cascade separate from its visible result. A masked model can
  // still apply further down; an explicit empty field must stop that lookup.
  function cascade(parent, element, origin, attribute = disclosure) {
    const local = keyword(element?.getAttribute(attribute));
    const metadata = { ...parent?.metadata };
    for (const key of fields) {
      const raw = element?.getAttribute(key);
      if (raw === '') delete metadata[key];
      else if (raw != null) metadata[key] = raw;
    }
    return {
      value: local ?? parent?.value ?? 'unknown',
      source: local ? origin : parent?.source ?? null,
      metadata
    };
  }
  function visible(state) {
    return state.value.startsWith('ai-') ? state : { ...state, metadata: {} };
  }
  function first(doc) {
    return Array.from(doc?.head?.querySelectorAll('meta[name]') ?? []).find(matches);
  }
  const defaults = meta => cascade(null, meta, 'page', 'content');
  const page = doc => visible(defaults(first(doc)));

  // parentElement deliberately stops at a shadow root; isConnected does not.
  function resolve(node) {
    const start = node?.nodeType === 3 ? node.parentElement : node;
    if (start?.nodeType !== 1) return page(null);
    let state = defaults(start.isConnected ? first(start.ownerDocument) : null);
    const chain = [];
    for (let el = start; el; el = el.parentElement) chain.push(el);
    while (chain.length) {
      const el = chain.pop();
      state = cascade(state, el, el);
    }
    return visible(state);
  }

  // Syntax only. URL() never requests a resource; disallow obvious repairs
  // (spaces, malformed escapes, incomplete web URLs) it would silently make.
  function validURL(raw) {
    if (/[\x00-\x20\x7f<>"\\]|%(?![\da-f]{2})|^https?:(?!\/\/[^/])/i.test(raw)) return false;
    try { new URL(raw, 'https://example.invalid/'); return true; }
    catch { return false; }
  }

  function validate(el, value, { meta, duplicate, inHead } = {}) {
    const problems = [];
    function note(code, message, raw, severity = 'error') {
      problems.push({ code, message, raw, severity });
    }
    if (meta) {
      if (duplicate) note('duplicate-meta', 'Only one disclosure meta is allowed.');
      if (!inHead) note('outside-head', 'Disclosure meta outside head cannot set the page default.');
      const content = el.getAttribute('content');
      if (!keyword(content)) note('invalid-content', 'Invalid or missing disclosure meta content.', content);
    }
    const raw = el.getAttribute(disclosure);
    if (raw !== null && !keyword(raw)) note('invalid-value', 'Invalid ai-disclosure; inheritance continues.', raw);
    const url = el.getAttribute('ai-prompt-url');
    if (url && !validURL(url)) note('invalid-url', 'Check the ai-prompt-url syntax.', url);
    if ((value === 'human-only' || (!meta && value === 'unknown')) && fields.some(k => el.getAttribute(k) !== null)) {
      note('ignored-metadata', `AI metadata does not apply here (${value}).`, undefined, 'warning');
    }
    return problems;
  }

  function label(value) {
    return labels[keyword(value)] ?? 'Unknown';
  }

  function badge(script) {
    const notice = document.createElement('span');
    notice.className = 'albedo-seal';
    notice.lang = 'en-GB';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-atomic', 'true');
    notice.style.cssText = 'display:inline-block;max-width:100%;box-sizing:border-box;padding:.35em .7em;border:1px solid;border-radius:.5em;background:#f7faf9;color:#173d3a;font:500 .875rem/1.5 system-ui,sans-serif;white-space:normal;overflow-wrap:anywhere';
    function refresh() {
      const meta = first(document);
      const value = defaults(meta).value;
      const text = value === 'unknown'
        ? `Page default for AI in text: Unknown (${meta ? 'invalid disclosure' : 'not declared'})`
        : `Page default for text (declared): ${label(value)}`;
      if (notice.textContent !== text) notice.textContent = text;
    }
    refresh();
    if (document.body.contains(script)) script.after(notice);
    else document.body.prepend(notice);
    const observer = new MutationObserver(() => {
      if (!notice.isConnected) observer.disconnect();
      else refresh();
    });
    observer.observe(document.documentElement, {
      childList:true, subtree:true, attributeFilter:['content','name']
    });
  }

  const api = { keyword, page, resolve, validate, label, fields, matches, defaults, cascade, visible, disclosure, values: Object.freeze(values) };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.AlbedoSeal = api;
    const script = document.currentScript;
    if (script?.hasAttribute('data-badge')) {
      if (document.body) badge(script);
      else document.addEventListener('DOMContentLoaded', () => badge(script), {once:true});
    }
  }
})();
