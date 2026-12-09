import { convertParsedNotation, renderHtml, restoreOriginal } from "./output.js";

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

// Aozora annotations can contain further gaiji annotations. Treat their
// balanced source ranges as indivisible without resolving glyph images.
function readAnnotation(source, at) {
  let depth = 1;
  let i = at + 2;
  while (i < source.length) {
    if (LINE_BREAK.test(source[i])) break;
    if (source.startsWith("［＃", i)) {
      depth++;
      i += 2;
      continue;
    }
    if (source[i] === "］") {
      i++;
      if (--depth === 0) return {end: i, closed: true};
      continue;
    }
    i += charAt(source, i).length;
  }
  return {end: i, closed: false};
}

function readDelimited(source, at, open, close, aozora = false) {
  let nested = false;
  let i = at + open.length;
  while (i < source.length) {
    const c = charAt(source, i);
    if (LINE_BREAK.test(c)) break;
    if (aozora && source.startsWith("［＃", i)) {
      const a = readAnnotation(source, i);
      i = a.end;
      if (!a.closed) break;
      continue;
    }
    if (c === close) return { end: i + c.length, readingEnd: i, nested };
    if (c === open) {
      nested = true;
      if (open === "(" || open === "（" || open === "〔") break;
    }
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
  let opening = null;
  const emitText = end => {
    if (cursor < end) segments.push({type: "text", span: span(cursor, end), raw: source.slice(cursor, end)});
  };
  const reset = end => {
    runStart = end;
    runKind = null;
    explicit = null;
  };
  const note = (code, start, end) => diagnostics.push({code, span: span(start, end)});
  const emitMarked = (type, rawStart, end, baseStart, baseEnd, readingStart, readingEnd, side, notation) => {
    emitText(rawStart);
    segments.push({
      type, span: span(rawStart, end), raw: source.slice(rawStart, end),
      baseSpan: span(baseStart, baseEnd), readingSpan: span(readingStart, readingEnd),
      base: source.slice(baseStart, baseEnd), reading: source.slice(readingStart, readingEnd),
      side, notation
    });
    cursor = end;
  };
  const extendRun = (kind, start) => {
    if (!kind || kind !== runKind) runStart = start;
    runKind = kind;
  };
  while (i < source.length) {
    const c = charAt(source, i);
    const next = i + c.length;
    if (LINE_BREAK.test(c)) {
      reset(next);
      i = next;
      continue;
    }
    if (!narou && source.startsWith("※［＃", i)) {
      const a = readAnnotation(source, i + 1);
      if (a.closed) {
        // The official gaiji-in-kanji-word rule treats the annotation as a
        // base token. Keep the original spelling, not a guessed Unicode glyph.
        extendRun("han", i);
      } else {
        note("unclosed-gaiji", i, a.end);
        reset(a.end);
      }
      i = a.end;
      continue;
    }
    if (!narou && c === "〔") {
      const a = readDelimited(source, i, "〔", "〕", true);
      const body = a.readingEnd === null ? "" : source.slice(next, a.readingEnd);
      // Accent-decomposed Latin word: treat the complete notation as one
      // lexical token. Do not interpret unrelated tortoise-shell brackets.
      if (!a.nested && LATIN.test(body) && /^[\p{Script=Latin}\p{Mark}'\x60^~:,\/&.-]+$/u.test(body)) {
        extendRun("latin", i);
        i = a.end;
        continue;
      }
    }
    // Preserve all non-ruby directives verbatim. Recognize only the ruby
    // and ruby-like annotations explicitly covered by the official forms.
    if (!narou && source.startsWith("［＃", i)) {
      const a = readAnnotation(source, i);
      if (!a.closed) {
        note("unclosed-annotation", i, a.end);
      } else {
        const raw = source.slice(i, a.end);
        const start = /^［＃(左に)?(ルビ|注記)付き］$/u.exec(raw);
        const end = /^［＃(左に)?「(.+?)」の(ルビ|注記)付き終わり］$/du.exec(raw);
        const backward = /^［＃「(.+?)」(の左に|に)「(.+?)」の(ルビ|注記)］$/du.exec(raw);
        if (start && (start[1] || start[2] === "注記")) {
          if (opening) {
            note("nested-annotation-range", opening.start, a.end);
            opening = null;
          } else {
            opening = {start: i, end: a.end, kind: start[2], side: start[1] ? "left" : "default"};
          }
        } else if (end && (end[1] || end[3] === "注記")) {
          const side = end[1] ? "left" : "default";
          if (opening && opening.kind === end[3] && opening.side === side &&
              cursor <= opening.start && opening.end < i) {
            const [r0, r1] = end.indices[2];
            emitMarked(end[3] === "ルビ" ? "ruby" : "note",
              opening.start, a.end, opening.end, i, i + r0, i + r1, side, "annotation-range");
          } else {
            note("unmatched-annotation-range", opening?.start ?? i, a.end);
          }
          opening = null;
        } else if (backward && (backward[2] === "の左に" || backward[4] === "注記")) {
          const target = backward[1];
          const side = backward[2] === "の左に" ? "left" : "default";
          const previous = segments.at(-1);
          // For right+left ruby the quoted target refers to the parent,
          // NOT to the parent plus its preceding right-reading notation.
          let base = null;
          if (previous?.type !== "text" && previous?.span.end === i && previous.base === target) {
            base = previous.baseSpan;
          } else if (i - target.length >= cursor && source.slice(i - target.length, i) === target) {
            base = span(i - target.length, i);
          }
          if (base) {
            const [r0, r1] = backward.indices[3];
            emitMarked(backward[4] === "ルビ" ? "ruby" : "note",
              i, a.end, base.start, base.end, i + r0, i + r1, side, "annotation-reference");
          } else {
            note("unmatched-annotation-base", i, a.end);
          }
        }
      }
      i = a.end;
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
      const part = readDelimited(source, i, c, close, !narou);
      const start = i;
      if (paren && !suppressed && (part.readingEnd === null || part.nested ||
          !NAROU_KANA.test(source.slice(next, part.readingEnd)))) {
        // This is ordinary parenthetical prose, not a ruby candidate.
        // Resume inside it so an independently valid ruby is not swallowed.
        extendRun(null, i);
        i = next;
        continue;
      }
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
        emitMarked("ruby", rawStart, part.end, baseStart, start, next, part.readingEnd,
          "default", paren ? "parentheses" : hasBar ? "explicit" : "implicit");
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
    extendRun(baseKind(c, runKind), i);
    i = next;
  }
  if (opening) note("unclosed-annotation-range", opening.start, source.length);
  emitText(source.length);
  return { source, format, segments, diagnostics };
}

export function parseNarou(source) {
  return parse(source, "narou");
}

export function parseAozora(source) {
  return parse(source, "aozora");
}

export { renderHtml, restoreOriginal };

export function convertNotation(result, target) {
  if (target !== "narou" && target !== "aozora") {
    throw new TypeError("target must be narou or aozora");
  }
  return convertParsedNotation(result, target, target === "narou" ? parseNarou : parseAozora);
}
