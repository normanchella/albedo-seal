# Albedo Seal · v0

**What does this page say about AI in its text?** Albedo Seal reads an author's HTML declarations and shows which one applies to each section. It cannot detect AI, verify a claim, identify a reviewer or establish legal compliance. The seal is a label, not a certificate.

An Eterna Artisan Tool. The code and interface text were written by Kazane, an AI agent using OpenAI Codex, to Norm's direction. Local prototype only. [MIT licence](LICENSE).

## Try it

Open **`index.html`** in a current browser, with the adjacent JavaScript and CSS files in place. No install, build, account or server. Select **Try a mixed page with one mistake**. The page says `human-only`, the aside says `ai-assisted`, and the paragraph inside it says `mixed`. That last value is invalid, so the paragraph still inherits `ai-assisted`.

Clear the example, then paste HTML and choose **Check HTML**, or drop or choose a single `.html` or `.htm` file. `L` numbers refer to opening tags in the source; `#` numbers refer to report entries. Editing the source clears the old result. Long lists open in batches of 50.

The checker reads strings, not a preview. It never turns the submitted HTML into browser elements, runs its scripts, follows its links or requests its resources. It uses plain text for results, including prompt URLs. It has no network calls, telemetry or saved history. Be mindful of browser extensions, clipboard history and terminal logs when checking private material.

## Add the badge to a local page

Copy **`albedo.js`** beside the page. Put the first line below in the head **only if that is the declaration you mean**. Put the script in the body where the badge should appear.

```html
<meta name="ai-disclosure" content="ai-assisted">
```

```html
<script src="albedo.js" data-badge></script>
```

Open `badge.html` for a working example with a different declaration. The badge uses visible text and a polite status region. It updates if the page declaration changes. It reports the **page default**, not a vote across sections: no valid default means **unknown**, even if a section or the root element has its own declaration. Omit `data-badge` to load the API without adding anything to the page.

## Check a folder

Use a recent Node.js (22 or later recommended). No packages to install. From this directory:

```sh
node check.js .
node check.js badge.html
node --test
```

Replace `.` with the folder to check. The command walks subfolders, reads `.html` and `.htm` case-insensitively, and skips symbolic links and `.git`. It reports each file and keeps going after errors.

| Exit | Meaning |
| --- | --- |
| 0 | No errors. Warnings or unknown declarations are allowed. |
| 1 | Invalid disclosure or prompt URL, duplicate disclosure meta or one outside the head. |
| 2 | Bad arguments, no HTML files, a read failure or a size limit. This takes precedence over 1. |

## How it reads a declaration

The reference is [AI Content Disclosure for HTML, 9 October 2026](https://www.w3.org/community/reports/ai-content-disclosure/CG-FINAL-ai-content-disclosure-20261009/), a **W3C Community Group final report**, not a W3C standard. The proposed attributes concern human-readable text, including alternatives such as `alt`, `title`, `aria-label` and `placeholder`, not the provenance of images, audio, video or code.

| Declaration | What the author asserts |
| --- | --- |
| `human-only` | No generative AI was involved in producing the text. |
| `ai-assisted` | AI was involved and a person reviewed the result before publication. |
| `ai-autonomous` | AI was involved and the result went out without human review. |

- Match the **whole** value ignoring ASCII case, not spaces. Empty and unrecognised values are errors, not overrides. `unknown` is a result, not a fourth keyword.
- Start with the element (or a text node's parent), then its nearest valid ancestor. Only then use the first matching `meta` in the document head. A bad first value still blocks the next one. Without any applicable declaration the result is **unknown**, never implicitly human-only.
- Resolve `ai-model`, `ai-provider` and `ai-prompt-url` separately, including on the first matching meta. An empty field clears just that field. A disclosure change does not reset metadata. Ignore it on human-only and unknown targets, but keep the inheritance chain available to descendants. A warning about ignored fields is not a failed check.
- Use DOM parents, not assigned slots. A shadow root stops the ancestor search, but a connected element can still use its page default. Ordinary template contents and detached trees have no page fallback. HTTP headers, `data-` attributes and JSON-LD do not supply a declaration.

### JavaScript

In a browser, `AlbedoSeal.page(document)` returns the page default. `AlbedoSeal.resolve(elementOrTextNode)` reads the current tree afresh on each call. Both return `{ value, source, metadata }`; the source is the declaring element, `'page'` or `null`. Read again after a move or edit. The badge watches the page default automatically.

For static input load `source.js` after `albedo.js` and use `AlbedoSeal.read(html)`, or in Node:

```js
const { read } = require('./source.js');
const { page, rows, problems } = read('<article ai-disclosure="AI-assisted"><p>Text</p></article>');
console.log(page.value, rows[1].value, problems); // unknown ai-assisted []
```

Rows cover section landmarks, elements carrying declarations or local fields, and elements with direct text or text alternatives. Static sources use report numbers instead of DOM references. `problems` includes a line, tag, severity, code, explanation and, where relevant, the offending value. Treat all results as untrusted data, never as markup or safe links.

## Checks, limits and verdict

`node --test` covers the nine numbered examples, including the two illustrative JSON-LD forms that make **no** HTML assertion. The fixtures keep the structure and replace the prose. When `_inputs/w3c-ai-disclosure-cg-report-2026-10-09.md` is present locally the same checks also run against the original fenced examples. The report is not distributed with the code.

Optional: run `node checks/browser.cjs` with Chromium on the path (or set `CHROME` to its executable). This opens the actual files offline, checks the badge and accessibility tree, changes a live DOM, feeds the checker hostile strings and dropped files, checks for injected nodes and new requests, and measures overflow at widths from 320 to 1440 pixels. It also checks the expected results in `checks/boundaries.cjs` against Chromium’s own HTML parser. Only those fixed test cases go through that parser, never submitted HTML. These are automated checks, not a visual or screen-reader review.

**Keep for local checks.** The live resolver and the two static tools share the same inheritance rules. A small string reader avoids running or loading untrusted material, at the cost of not being a complete browser HTML parser. It handles ordinary nesting, common omitted end tags, raw text, numeric and common named references, templates and basic declarative shadow roots. Unusual named references, foreign markup, broken nesting and browser error recovery can give different results. It does not run page scripts or inspect other documents. For dynamically changed pages, inspect the live DOM on a trusted page instead.

Files must be UTF-8 and at most 4 MiB. The reader accepts up to 4,194,304 UTF-16 code units, 50,000 elements and 1,024 levels. It refuses larger inputs rather than returning a partial result. Displayed field values are shortened after 240 code units; the API retains the original values. URL checks use a dummy base for relative paths and flag common syntax errors, not the destination, scheme safety or contents. No prompt is fetched.

### Known limits

- In older pages, a script containing `<!--<script>` can make the static reader stop at the wrong `</script>`. It may then report a later disclosure as outside the head.
- The command skips symbolic links even when the folder you give it is itself a link. If it says “No HTML files found”, try the folder’s real path.
- Setting `ai-model=""` on a `human-only` section clears an inherited model. The checker still warns that it ignores the metadata there. The clearing works and the warning is not an error.
