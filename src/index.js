// Rubyflam — shared source-position scanner.
// Ruby character/range/length rules adapted from JO runtime/transform-shared.js
// blob 24518621cb7816f8daee6bc67911a14bed74cac6. See docs/COMPATIBILITY.md.
const HAN = /\p{Script=Han}/u;
const HIRA = /\p{Script=Hiragana}/u;
const KATA = /\p{Script=Katakana}/u;
const LATIN = /\p{Script=Latin}/u;
const SPECIAL_HAN = new Set(["仝", "々", "〆", "〇", "ヶ"]);
const LINE_BREAK = /[\r\n\u2028\u2029]/u;
const NAROU_KANA = /^(?:\p{Script=Hiragana}|\p{Script=Katakana}|[\u30FC\u30FB])+$/u;
const span = (start, end) => ({ start, end });

function charAt(source, at) {
  return String.fromCodePoint(source.codePointAt(at));
}

function baseKind(c, previous) {
  if (SPECIAL_HAN.has(c) || HAN.test(c)) return "han";
  if (HIRA.test(c)) return "hiragana";
  if (KATA.test(c)) return "katakana";
  if (c === "ー" || c === "\u3099" || c === "\u309a") {
    return previous === "hiragana" || previous === "katakana" ? previous : null;
  }
  if (LATIN.test(c)) return "latin";
  return null;
}

function readDelimited(source, at, open, close) {
  let nested = false;
  let i = at + open.length;
  while (i < source.length) {
    const c = charAt(source, i);
    if (LINE_BREAK.test(c)) break;
    if (c === close) return { end: i + c.length, readingEnd: i, nested };
    if (c === open) nested = true;
    i += c.length;
  }
  return { end: i, readingEnd: null, nested };
}

function withinRubyLengthLimit(value, maxLength) {
  return value.length > 0 && Array.from(value).length <= maxLength;
}

function parse(source, format) {
  if (typeof source !== "string") throw new TypeError("source must be a string");
  const narou = format === "narou";
  const segments = [];
  const diagnostics = [];
  let cursor = 0;
  let i = 0;
  let runStart = 0;
  let runKind = null;
  let explicit = null;
  const emitText = end => {
    if (cursor < end) segments.push({type: "text", span: span(cursor, end), raw: source.slice(cursor, end)});
  };
  const reset = end => {
    runStart = end;
    runKind = null;
    explicit = null;
  };
  const note = (code, start, end) => diagnostics.push({code, span: span(start, end)});
  while (i < source.length) {
    const c = charAt(source, i);
    const next = i + c.length;
    if (LINE_BREAK.test(c)) {
      reset(next);
      i = next;
      continue;
    }
    // Aozora non-ruby annotations are opaque in this first slice.
    // Never recognize bracket-like text inside them as a regular ruby.
    if (!narou && source.startsWith("［＃", i)) {
      const annotation = readDelimited(source, i, "［", "］");
      if (annotation.readingEnd === null) note("unclosed-annotation", i, annotation.end);
      i = annotation.end;
      reset(i);
      continue;
    }
    if (c === "｜" || (narou && c === "|")) {
      explicit = i;
      runKind = null;
      runStart = next;
      i = next;
      continue;
    }
    const paren = narou && (c === "(" || c === "（");
    if (c === "《" || paren) {
      const close = c === "《" ? "》" : c === "(" ? ")" : "）";
      // Parentheses outside a possible ruby are ordinary text. Do not eat a
      // separate ruby inside an unrelated parenthetical expression.
      const suppressed = paren && explicit === i - 1;
      const potential = !paren || suppressed || (runKind === "han" && runStart < i);
      if (!potential) {
        runKind = null;
        runStart = next;
        i = next;
        continue;
      }
      const part = readDelimited(source, i, c, close);
      const start = i;
      if (part.readingEnd === null || part.nested) {
        if (!paren) note(part.nested ? "nested-ruby" : "unclosed-ruby", start, part.end);
        i = part.end;
        reset(i);
        continue;
      }
      // Suppression consumes its syntactic scope, but keeps literal raw text.
      // Whether Narou's display hides the bar is still an observation case.
      if (suppressed) {
        i = part.end;
        reset(i);
        continue;
      }
      const hasBar = !paren && explicit !== null;
      const baseStart = hasBar ? explicit + 1 : runStart;
      const rawStart = hasBar ? explicit : baseStart;
      const base = source.slice(baseStart, start);
      const reading = source.slice(next, part.readingEnd);
      const implicitKindOK = narou ? runKind === "han" : runKind !== null;
      const validBase = hasBar || implicitKindOK;
      const validReading = !narou || hasBar || NAROU_KANA.test(reading);
      const withinLimit = !narou || (
        withinRubyLengthLimit(base, 10) && withinRubyLengthLimit(reading, 10)
      );
      // Narou's help warns about these characters but does not specify all
      // acceptance cases. Do not silently truncate or claim exact parity.
      const ambiguousSymbols = narou && /[&"<>]/u.test(base + reading);
      if (validBase && base.length && reading.length && validReading && withinLimit && !ambiguousSymbols) {
        emitText(rawStart);
        segments.push({
          type: "ruby", span: span(rawStart, part.end),
          raw: source.slice(rawStart, part.end),
          baseSpan: span(baseStart, start), readingSpan: span(next, part.readingEnd),
          base, reading, side: "default",
          notation: paren ? "parentheses" : hasBar ? "explicit" : "implicit"
        });
        cursor = part.end;
      } else if (!paren) {
        const code = ambiguousSymbols ? "unverified-symbol" :
          !withinLimit ? "length-limit" : "unrecognized-ruby";
        note(code, hasBar ? explicit : start, part.end);
      }
      i = part.end;
      reset(i);
      continue;
    }
    // Iterate by code point, but retain source indices in UTF-16 units.
    const kind = baseKind(c, runKind);
    if (!kind || kind !== runKind) runStart = i;
    runKind = kind;
    i = next;
  }
  emitText(source.length);
  return { source, format, segments, diagnostics };
}

export function parseNarou(source) {
  return parse(source, "narou");
}

export function parseAozora(source) {
  return parse(source, "aozora");
}

export function restoreOriginal(result) {
  return result.segments.map(segment => segment.raw).join("");
}
