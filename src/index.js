import { convertParsedNotation, renderHtml, restoreOriginal } from "./output.js";

// Rubyflam — shared source-position scanner.
// Ruby character/range/length rules adapted from JO runtime/transform-shared.js
// blob 24518621cb7816f8daee6bc67911a14bed74cac6. See docs/COMPATIBILITY.md.
const HAN = /\p{Script=Han}/u;
const HIRA = /\p{Script=Hiragana}/u;
const KATA = /\p{Script=Katakana}/u;
const LATIN = /\p{Script=Latin}/u;
// Aozora input manual §§4-1, 5, 6: three alphabets and embedded punctuation.
const AOZORA_ALPHABET = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u;
const AOZORA_WORD_PUNCTUATION = /[.,·・:;?!&'’．，：；？！＆-]/u;
// A bounded raw accent range, not a glyph decoder. The official accent
// table includes macron (_) and the range may cover a whole sentence.
const ACCENT_BODY = /^[\p{Script=Latin}\p{Mark}\d '’\x60^~:,\/&._;?!-]+$/u;
const ACCENT_MARK = /[a-z]['\x60^~:,&\/_]/i;
const SPECIAL_HAN = new Set(["仝", "々", "〆", "〇", "ヶ"]);
const LINE_BREAK = /[\r\n\u2028\u2029]/u;
// Exact legacy JO block ranges, including combining dakuten. Keep these
// separate from the official Narou profile's provisional character rules.
const LEGACY_KANA = /^[\u3040-\u309f\u30a0-\u30ff\u31f0-\u31ff\uff66-\uff9d]+$/u;
const NAROU_KANA = /^(?:\p{Script=Hiragana}|\p{Script=Katakana}|[\u30FC\u30FB])+$/u;
// Public Narou rendered examples (2024-09-08 author experiment) show
// ASCII/fullwidth Latin and mixed Han/Latin implicit runs, and 々 is
// not an implicit parent at a round parenthesis. Keep legacy isolated.
const NAROU_LATIN = /[A-Za-zＡ-Ｚａ-ｚ]/u;
const span = (start, end) => ({ start, end });
// Legacy JO's explicitly requested loose parent boundary. Official modes
// never consult this rule.
const LOOSE_BOUNDARY = /[\s\u3000。、，．,.!！?？:：;；\/／\\|｜「」『』（）()［］\[\]【】〈〉《》<>]/u;
export const DEFAULT_RUBY_MARKERS = Object.freeze({open:"《",close:"》"});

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

// Gaiji syntax describes both ideographs and non-ideographic symbols.
// Classify only documented labels and explicit valid Unicode scalars;
// never derive a glyph from a descriptive name or a JIS number alone.
function gaijiKind(raw, previous) {
  const body=raw.slice(3,-1);
  const unicode=/(?:^|、)\s*U\+([0-9A-Fa-f]{4,6})(?=\s*(?:、|$))/u.exec(body);
  if(unicode){
    const cp=Number.parseInt(unicode[1],16);
    if(cp<=0x10ffff && !(cp>=0xd800 && cp<=0xdfff)){
      const c=String.fromCodePoint(cp);
      return {kind:AOZORA_ALPHABET.test(c)?"alphabet":baseKind(c,previous),known:true};
    }
    return {kind:null,known:false};
  }
  if(/(?:^|、)\s*第[34３４]水準/u.test(body) || /^「[^」]*(?:へん|つくり|＋)[^」]*」/u.test(body)) return {kind:"han",known:true};
  if(/^二の字点(?:、|$)/u.test(body)) return {kind:"han",known:true};
  if(/^ギリシア小文字ファイナルSIGMA(?:、|$)/u.test(body)) return {kind:"alphabet",known:true};
  if(/^コト(?:、|$)/u.test(body)) return {kind:"katakana",known:true};
  if(/^(?:感嘆符|疑問符|ローマ数字)/u.test(body)) return {kind:null,known:true};
  return {kind:null,known:false};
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

function readDelimited(source, at, open, close, aozora = false, legacy = false) {
  let nested = false;
  let i = at + open.length;
  while (i < source.length) {
    const c = charAt(source, i);
    if (!legacy && LINE_BREAK.test(c)) break;
    if (aozora && source.startsWith("［＃", i)) {
      const a = readAnnotation(source, i);
      i = a.end;
      if (!a.closed) break;
      continue;
    }
    if (source.startsWith(close, i)) return { end: i + close.length, readingEnd: i, nested };
    if (!legacy && source.startsWith(open, i)) {
      nested = true;
      if (open === "(" || open === "（" || open === "〔") break;
    }
    i += c.length;
  }
  return { end: i, readingEnd: null, nested };
}

// Self-contained explicit tags have unambiguous scope. Scan only until the
// next opener, closer or line boundary, including on malformed input.
function readGenericTag(source, at, pixiv) {
  const open = pixiv ? "[[rb:" : "#";
  const close = pixiv ? "]]" : "#";
  const sep = pixiv ? ">" : "__";
  const start = at + open.length;
  let i = start, split = -1, extra = false;
  while (i < source.length) {
    if (LINE_BREAK.test(source[i])) break;
    if (source.startsWith(close, i)) {
      const stop = pixiv ? i : i - 2;
      const end = i + close.length;
      if (split < 0 || extra || (!pixiv && source.slice(stop,i) !== "__")) return {end:pixiv?end:i};
      let b0=start,b1=split,r0=split+sep.length,r1=stop;
      if(pixiv){
        while(b0<b1 && /\s/u.test(source[b0])) b0++;
        while(b1>b0 && /\s/u.test(source[b1-1])) b1--;
        while(r0<r1 && /\s/u.test(source[r0])) r0++;
        while(r1>r0 && /\s/u.test(source[r1-1])) r1--;
      }
      return b0<b1 && r0<r1 ? {end,b0,b1,r0,r1} : {end:pixiv?end:i};
    }
    if (pixiv && source.startsWith(open,i)) break;
    if (source.startsWith(sep,i)) {
      if(split<0) split=i;
      else if(pixiv || !source.startsWith("__#",i)) extra=true;
      i+=sep.length;
    }else i+=charAt(source,i).length;
  }
  return {end:pixiv?i:at+1};
}

function withinRubyLengthLimit(value, maxLength) {
  if (!value.length) return false;
  if (maxLength === null) return true;
  let count = 0;
  for (const c of value) if (++count > maxLength) return false;
  return true;
}

// The published example also establishes 20 kana characters in the
// reading, beyond the general 10-character help limit. One rule serves
// parsing and conversion; exact unobserved character boundaries remain provisional.
// All non-legacy modes use the same rule record and scanner. Unknown
// site details are not invented; 60 is a protective local fallback.
const STANDARD = Object.freeze({
  maxBaseLength:60,maxRubyLength:60,maxKanaRubyLength:undefined,
  maxAsciiBaseLength:undefined,maxAsciiRubyLength:undefined,
  implicitBase:"none",implicitReading:"any",parentheses:"none",
  angle:true,alternateAngle:false,pixiv:false,hash:false,annotations:false,
  fullwidthBar:true,halfwidthBar:true,escapeAngle:false,escapeParentheses:"none",
  symbols:"any"
});
const HAN_PROFILE={maxBaseLength:20,maxRubyLength:50,implicitBase:"han",escapeAngle:true};
const profile=(overrides)=>Object.freeze({...STANDARD,...overrides});
export const RUBY_PROFILES=Object.freeze({
  generic:profile({implicitBase:"mixed",parentheses:"explicit-any",alternateAngle:true,
    pixiv:true,hash:true,annotations:true,escapeAngle:true,escapeParentheses:"hide"}),
  narou:profile({maxBaseLength:10,maxRubyLength:10,maxKanaRubyLength:20,
    implicitBase:"narou",implicitReading:"kana",parentheses:"kana",
    escapeParentheses:"preserve",symbols:"narou"}),
  aozora:profile({maxBaseLength:0,maxRubyLength:0,implicitBase:"aozora",
    annotations:true,halfwidthBar:false}),
  kakuyomu:profile(HAN_PROFILE),
  estar:profile(HAN_PROFILE),
  noveldays:profile({...HAN_PROFILE,symbols:"noveldays"}),
  novelup:profile({maxBaseLength:50,maxRubyLength:50,implicitBase:"han-ascii",
    parentheses:"any",escapeAngle:true,escapeParentheses:"hide"}),
  hameln:profile({maxBaseLength:20,maxRubyLength:20,maxAsciiBaseLength:60,maxAsciiRubyLength:60}),
  pixiv:profile({angle:false,pixiv:true,fullwidthBar:false,halfwidthBar:false}),
  note:profile({}),
  novema:profile({})
});
const limitKeys=["maxBaseLength","maxRubyLength","maxKanaRubyLength","maxAsciiBaseLength","maxAsciiRubyLength"];
const enumValues={implicitBase:["none","han","narou","han-ascii","aozora","mixed"],
  implicitReading:["any","kana"],parentheses:["none","kana","explicit-any","any"],
  escapeParentheses:["none","hide","preserve"],symbols:["any","narou","noveldays"]};
const boolKeys=["angle","alternateAngle","pixiv","hash","annotations","fullwidthBar","halfwidthBar","escapeAngle"];
// Resolve the profile's ordinary bracket pairs, then optional replacement
// and additions. Tags and Aozora directives retain their own syntax.
function resolveMarkers(rules,options){
  function token(s){
    if(typeof s!=="string"||!s.length||LINE_BREAK.test(s)) throw new TypeError("ruby marker must be a nonempty string without line breaks");
    return s;
  }
  function list(value,key){
    if(!Array.isArray(value)) throw new TypeError(key+" must be an array");
    return value;
  }
  function pair(value){
    if(!value||typeof value!=="object") throw new TypeError("invalid ruby marker pair");
    if(value.explicitOnly!==undefined&&typeof value.explicitOnly!=="boolean") throw new TypeError("explicitOnly must be boolean");
    return {open:token(value.open),close:token(value.close),kind:"custom",explicitOnly:value.explicitOnly===true};
  }
  const defaults=[];
  if(rules.angle) defaults.push({open:"《",close:"》",kind:"angle"});
  if(rules.alternateAngle) defaults.push({open:"≪",close:"≫",kind:"angle",explicitOnly:true});
  if(rules.parentheses!=="none") defaults.push({open:"(",close:")",kind:"paren"},{open:"（",close:"）",kind:"paren"});
  const pairs=options.markers===undefined?defaults:list(options.markers,"markers").map(pair);
  if(options.additionalMarkers!==undefined) pairs.push(...list(options.additionalMarkers,"additionalMarkers").map(pair));
  const bars=options.baseMarkers===undefined?
    [rules.fullwidthBar?"｜":null,rules.halfwidthBar?"|":null].filter(Boolean):
    list(options.baseMarkers,"baseMarkers").map(token);
  if(options.additionalBaseMarkers!==undefined) bars.push(...list(options.additionalBaseMarkers,"additionalBaseMarkers").map(token));
  const seen=new Set();
  for(const marker of [...pairs.map(x=>x.open),...bars]){
    if(seen.has(marker)) throw new RangeError("conflicting ruby marker: "+marker);
    if((rules.pixiv&&marker==="[[rb:")||(rules.hash&&marker==="#")||
       (rules.annotations&&["［＃","※［＃"].includes(marker))) throw new RangeError("reserved ruby marker: "+marker);
    seen.add(marker);
  }
  pairs.sort((a,b)=>b.open.length-a.open.length);
  bars.sort((a,b)=>b.length-a.length);
  return {pairs,bars};
}
function resolveRules(name,options={}){
  if(!Object.hasOwn(RUBY_PROFILES,name)) throw new RangeError("unknown ruby profile: "+name);
  const rules={...RUBY_PROFILES[name]};
  // An explicit ordinary limit replaces the profile's conditional limits
  // on that dimension; explicit conditional overrides may opt back in.
  if(options.maxBaseLength!==undefined) rules.maxAsciiBaseLength=undefined;
  if(options.maxRubyLength!==undefined){
    rules.maxKanaRubyLength=undefined;rules.maxAsciiRubyLength=undefined;
  }
  for(const key of limitKeys){
    const v=options[key];
    if(v===undefined) continue;
    if(!Number.isSafeInteger(v)||v<0) throw new RangeError(key+" must be a nonnegative safe integer");
    rules[key]=v;
  }
  for(const [key,values] of Object.entries(enumValues)){
    if(options[key]===undefined) continue;
    if(!values.includes(options[key])) throw new RangeError("invalid "+key);
    rules[key]=options[key];
  }
  for(const key of boolKeys){
    if(options[key]===undefined) continue;
    if(typeof options[key]!=="boolean") throw new TypeError(key+" must be boolean");
    rules[key]=options[key];
  }
  return {...rules,...resolveMarkers(rules,options)};
}
const asciiAlnum=/^[A-Za-z0-9]+$/u;
function configuredPairFits(base,reading,rules){
  const b=rules.maxAsciiBaseLength!==undefined && asciiAlnum.test(base) ?
    rules.maxAsciiBaseLength : rules.maxBaseLength;
  const r=rules.maxAsciiRubyLength!==undefined && asciiAlnum.test(reading) ?
    rules.maxAsciiRubyLength : rules.maxKanaRubyLength!==undefined && NAROU_KANA.test(reading) ?
    rules.maxKanaRubyLength : rules.maxRubyLength;
  return withinRubyLengthLimit(base,b===0?null:b) &&
    withinRubyLengthLimit(reading,r===0?null:r);
}
const narouPairFits=(base,reading)=>configuredPairFits(base,reading,RUBY_PROFILES.narou);
function symbolsFit(base,reading,rules){
  if(rules.symbols==="narou") return !/[&"<>]/u.test(base+reading);
  // NOVEL DAYS lists 18 supported special characters; unlisted symbols
  // are conservative rejections until the actual editor is observed.
  if(rules.symbols==="noveldays") return /^[\p{L}\p{M}\p{N}・=＝\-&＆'%％!！?？@＠+＋]+$/u.test(base+reading);
  return true;
}

function finiteLimit(value) {
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function inspectRubyPairLimits(base, ruby, options = {}) {
  const baseLength = Array.from(String(base ?? "")).length;
  const rubyLength = Array.from(String(ruby ?? "")).length;
  const maxBaseLength = finiteLimit(options.maxBaseLength);
  const maxRubyLength = finiteLimit(options.maxRubyLength);
  const baseWithinLimit = maxBaseLength === null || baseLength <= maxBaseLength;
  const rubyWithinLimit = maxRubyLength === null || rubyLength <= maxRubyLength;
  return {baseLength, rubyLength, maxBaseLength, maxRubyLength,
    baseWithinLimit, rubyWithinLimit, accepted:baseWithinLimit && rubyWithinLimit};
}

function parse(source, format, legacy = null, rules = legacy ? null : resolveRules(format)) {
  if (typeof source !== "string") throw new TypeError("source must be a string");
  const generic = rules?.implicitBase === "mixed";
  const aozora = rules?.annotations === true;
  const alphabetScope = rules?.implicitBase === "aozora" || generic;
  const maxBase = finiteLimit(legacy?.maxBaseLength);
  const maxReading = finiteLimit(legacy?.maxRubyLength);
  const pairFits = legacy ? (base, reading) => withinRubyLengthLimit(base,maxBase) &&
    withinRubyLengthLimit(reading,maxReading) : (base,reading)=>configuredPairFits(base,reading,rules);
  const segments = [];
  const diagnostics = [];
  let cursor = 0;
  let i = 0;
  let runStart = 0;
  let runKind = null;
  let looseStart = 0;
  let explicit = null;
  let explicitEnd = null;
  let opening = null;
  let referenceFloor = 0;
  const emitText = end => {
    if (cursor < end) segments.push({type: "text", span: span(cursor, end), raw: source.slice(cursor, end)});
  };
  const reset = end => {
    runStart = end;
    looseStart = end;
    runKind = null;
    explicit = null;
    explicitEnd = null;
  };
  const note = (code, start, end) => diagnostics.push({code, span: span(start, end)});
  const emitMarked = (type, rawStart, end, baseStart, baseEnd, readingStart, readingEnd, side, notation) => {
    // Tag and annotation entry points must obey the same limits as
    // ordinary delimiter pairs. Reject the whole scope; never truncate.
    if(rules){
      const base=source.slice(baseStart,baseEnd), reading=source.slice(readingStart,readingEnd);
      if(!pairFits(base,reading)||!symbolsFit(base,reading,rules)){
        note(!pairFits(base,reading)?"length-limit":"unverified-symbol",rawStart,end);
        return;
      }
    }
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
    if (generic && (kind === "han" || kind === "alphabet" || kind === "latin")) kind="generic-base";
    if (!kind || kind !== runKind) runStart = start;
    runKind = kind;
  };
  while (i < source.length) {
    const c = charAt(source, i);
    const next = i + c.length;
    if (LINE_BREAK.test(c)) {
      referenceFloor=next;
      if(legacy){
        // Legacy explicit scopes can cross a newline; implicit ones cannot.
        runStart=next;
        runKind=null;
        looseStart=next;
      }else reset(next);
      i = next;
      continue;
    }
    if (rules && ((rules.pixiv && source.startsWith("[[rb:",i)) || (rules.hash && c === "#"))) {
      const pixiv=source.startsWith("[[rb:",i);
      const tag=readGenericTag(source,i,pixiv);
      if (tag.b0 !== undefined) {
        // The hash form with a single middle dot is also used for emphasis.
        // Do not silently reinterpret this conflicting meaning as ruby.
        if (!pixiv && source.slice(tag.r0,tag.r1)==="・") {
          note("ambiguous-emphasis-tag",i,tag.end);
          i=tag.end;reset(i);continue;
        }
        emitMarked("ruby",i,tag.end,tag.b0,tag.b1,tag.r0,tag.r1,"default",pixiv?"pixiv":"hash");
        i=tag.end;reset(i);continue;
      }
      if(pixiv){
        note("unrecognized-ruby-tag",i,tag.end);
        i=tag.end;reset(i);continue;
      }
      // A hash is common ordinary text. Do not consume unrelated markup
      // when the whole tag is not recognized.
    }
    if (aozora && source.startsWith("※［＃", i)) {
      const a = readAnnotation(source, i + 1);
      if (a.closed) {
        const g=gaijiKind(source.slice(i,a.end),runKind);
        extendRun(g.kind,i);
        if(!g.known) note("unclassified-gaiji",i,a.end);
      } else {
        note("unclosed-gaiji", i, a.end);
        reset(a.end);
      }
      i = a.end;
      continue;
    }
    if (aozora && c === "〔") {
      const a = readDelimited(source, i, "〔", "〕", true);
      const body = a.readingEnd === null ? "" : source.slice(next, a.readingEnd);
      // Preserve the complete accent range; never split its delimiters.
      // A multiword range requires explicit ruby scope rather than guessing
      // which enclosed word should be the parent.
      if (!a.nested && ACCENT_BODY.test(body) && ACCENT_MARK.test(body)) {
        extendRun(body.includes(" ") ? null : "alphabet", i);
        i = a.end;
        continue;
      }
    }
    // Preserve all non-ruby directives verbatim. Recognize only the ruby
    // and ruby-like annotations explicitly covered by the official forms.
    if (aozora && source.startsWith("［＃", i)) {
      const a = readAnnotation(source, i);
      if (!a.closed) {
        note("unclosed-annotation", i, a.end);
        if(opening) opening.invalid=true;
      } else {
        const raw = source.slice(i, a.end);
        const start = /^［＃(左に)?(ルビ|注記)付き］$/u.exec(raw);
        const end = /^［＃(左に)?「(.+?)」の(ルビ|注記)付き終わり］$/du.exec(raw);
        const backward = /^［＃「(.+?)」(の左に|に)「(.+?)」の(ルビ|注記)］$/du.exec(raw);
        if (start && (start[1] || start[2] === "注記")) {
          if (opening) {
            note("nested-annotation-range", opening.start, a.end);
            opening.depth++;
            opening.invalid=true;
          } else {
            opening = {start: i, end: a.end, kind: start[2], side: start[1] ? "left" : "default",depth:1,invalid:false};
          }
        } else if (end && (end[1] || end[3] === "注記")) {
          const side = end[1] ? "left" : "default";
          const nestedClose=opening && opening.depth>1;
          if(nestedClose){
            opening.depth--;
          } else if (opening && !opening.invalid && opening.kind === end[3] && opening.side === side &&
              cursor <= opening.start && opening.end < i) {
            const [r0, r1] = end.indices[2];
            emitMarked(end[3] === "ルビ" ? "ruby" : "note",
              opening.start, a.end, opening.end, i, i + r0, i + r1, side, "annotation-range");
          } else {
            const code=opening && (opening.invalid || cursor>opening.start) ?
              "overlapping-annotation-range" : "unmatched-annotation-range";
            note(code, opening?.start ?? i, a.end);
          }
          if(!nestedClose) opening=null;
        } else if (backward && (backward[2] === "の左に" || backward[4] === "注記")) {
          const target = backward[1];
          const side = backward[2] === "の左に" ? "left" : "default";
          const previous = segments.at(-1);
          // For right+left ruby the quoted target refers to the parent,
          // NOT to the parent plus its preceding right-reading notation.
          let base = null;
          if (previous?.type !== "text" && previous?.span.end === i && previous.base === target) {
            base = previous.baseSpan;
          } else if (i - target.length >= Math.max(cursor,referenceFloor) && source.slice(i - target.length, i) === target) {
            base = span(i - target.length, i);
          }
          if (base) {
            const [r0, r1] = backward.indices[3];
            emitMarked(backward[4] === "ルビ" ? "ruby" : "note",
              i, a.end, base.start, base.end, i + r0, i + r1, side, "annotation-reference");
          } else {
            note("unmatched-annotation-base", i, a.end);
          }
        } else if(opening) {
          // Unknown layout directives inside a range are not literal parent
          // characters. Keep their raw source instead of inventing layout.
          opening.invalid=true;
          note("unsupported-annotation-in-range",i,a.end);
        }
      }
      referenceFloor=a.end;
      i = a.end;
      reset(i);
      continue;
    }
    const customOpen = legacy && source.startsWith(legacy.markers.open, i);
    let pair=rules?.pairs.find(p=>(!p.explicitOnly||explicit!==null)&&source.startsWith(p.open,i));
    const bar=legacy ? (c==="｜"||c==="|"?c:null) : rules.bars.find(s=>source.startsWith(s,i));
    if (!customOpen && bar && (!pair || bar.length>pair.open.length)) {
      explicit = i;
      explicitEnd = i+bar.length;
      runKind = null;
      runStart = explicitEnd;
      looseStart = explicitEnd;
      i = explicitEnd;
      continue;
    }
    const paren = pair?.kind==="paren";
    const angle = pair && !paren;
    const hideEscape = (paren && rules.escapeParentheses==="hide") ||
      (angle && rules.escapeAngle);
    if (hideEscape && explicitEnd === i) {
      // Escape only the opener, or the whole balanced expression if present.
      // Raw source remains reversible; the escape bar is not displayed.
      const part=readDelimited(source,i,pair.open,pair.close,true);
      const end=part.readingEnd !== null && !part.nested ? part.end : i+pair.open.length;
      emitText(explicit);
      segments.push({type:"text",span:span(explicit,end),raw:source.slice(explicit,end),display:source.slice(i,end)});
      cursor=end;i=end;reset(i);continue;
    }
    if(pair?.open==="《" && pair.close==="》" && format!=="narou" && format!=="aozora" && source.startsWith("《《",i)){
      // Emphasis is not ruby. Preserve the syntax as literal text and do
      // not consume an adjacent independent ruby.
      let end=i+2;
      while(end<source.length && !LINE_BREAK.test(source[end]) &&
          !source.startsWith("》》",end) && !source.startsWith("《《",end)) end+=charAt(source,end).length;
      if(source.startsWith("》》",end)) end+=2;
      i=end;reset(i);continue;
    }
    if (legacy ? customOpen : pair) {
      const open = legacy ? legacy.markers.open : pair.open;
      const close = legacy ? legacy.markers.close : pair.close;
      const readingStart = i + open.length;
      // Parentheses outside a possible ruby are ordinary text. Do not eat a
      // separate ruby inside an unrelated parenthetical expression.
      const suppressed = paren && rules.escapeParentheses==="preserve" && explicitEnd === i;
      const potential = !paren || suppressed ||
        (explicit !== null && explicitEnd < i) ||
        (runKind !== null && runStart < i && (rules?.implicitBase!=="mixed" || runKind==="generic-base"));
      if (!potential) {
        runKind = null;
        runStart = next;
        i = next;
        continue;
      }
      const part = readDelimited(source, i, open, close, aozora, !!legacy);
      const start = i;
      if (paren && !suppressed && (part.readingEnd === null || part.nested ||
          rules.parentheses!=="any" && !(rules.parentheses==="explicit-any" && explicit !== null && explicitEnd<i) && !NAROU_KANA.test(source.slice(next, part.readingEnd)))) {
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
      let hasBar = explicit !== null;
      const reading = source.slice(readingStart, part.readingEnd);
      // JO accepts a strict implicit range first, then its optional loose
      // range. An unusable explicit range can fall back to an implicit one.
      if (legacy && hasBar && !pairFits(source.slice(explicitEnd,start),reading)) {
        // The old normalizer never inserts a second bar in an already
        // explicit candidate, even when the pair is too long.
        if(legacy.normalizeOnly){
          i=part.end;
          reset(i);
          continue;
        }
        hasBar=false;
      }
      let baseStart = hasBar ? explicitEnd : runStart;
      let implicitKindOK = legacy ? runKind === "han" : runKind !== null && rules.implicitBase!=="none";
      if (legacy && !hasBar && legacy.allowLooseImplicitBase === true &&
          (!implicitKindOK || !pairFits(source.slice(baseStart,start),reading))) {
        baseStart=looseStart;
        implicitKindOK=baseStart<start;
      }
      const rawStart = hasBar ? explicit : baseStart;
      const base = source.slice(baseStart, start);
      const validBase = hasBar || implicitKindOK;
      const validReading = hasBar || (legacy ? LEGACY_KANA.test(reading.trim()) : rules.implicitReading==="any" || NAROU_KANA.test(reading));
      const withinLimit = pairFits(base, reading);
      // Narou's help warns about these characters but does not specify all
      // acceptance cases. Do not silently truncate or claim exact parity.
      const ambiguousSymbols = rules && !symbolsFit(base,reading,rules);
      if (validBase && base.length && reading.length && validReading && withinLimit && !ambiguousSymbols) {
        emitMarked("ruby", rawStart, part.end, baseStart, start, readingStart, part.readingEnd,
          "default", paren ? "parentheses" : hasBar ? "explicit" : "implicit");
      } else if (!paren || (rules && !withinLimit)) {
        const code = ambiguousSymbols ? "unverified-symbol" :
          !withinLimit ? "length-limit" : "unrecognized-ruby";
        note(code, hasBar ? explicit : start, part.end);
      }
      i = part.end;
      reset(i);
      continue;
    }
    // Iterate by code point, but retain source indices in UTF-16 units.
    const alphabet = alphabetScope && (
      AOZORA_ALPHABET.test(c) ||
      (runKind === "alphabet" && AOZORA_WORD_PUNCTUATION.test(c) &&
        next < source.length && AOZORA_ALPHABET.test(charAt(source, next)))
    );
    const kind = baseKind(c, runKind);
    // Do not allow the Aozora/JO iteration-mark class to leak into Narou.
    // Mixed Latin/Han form a single implicit candidate.
    const narouKind = c !== "々" && (kind === "han" || NAROU_LATIN.test(c)) ? "narou-base" : null;
    const genericKind = generic && (/[0-9０-９]/u.test(c) ||
      (runKind === "generic-base" && AOZORA_WORD_PUNCTUATION.test(c) &&
        /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}0-9０-９]$/u.test(source.slice(Math.max(0,i-2),i)) &&
        next<source.length && AOZORA_ALPHABET.test(charAt(source,next)))) ? "generic-base" : alphabet ? "alphabet" : kind;
    const mode=rules?.implicitBase;
    const hanAscii=kind==="han" || /[A-Za-z0-9]/u.test(c);
    extendRun(legacy ? kind : mode==="narou" ? narouKind :
      mode==="han" ? (kind==="han"?"han":null) :
      mode==="han-ascii" ? (hanAscii?"han-ascii":null) :
      mode==="none" ? null : genericKind, i);
    if (legacy && LOOSE_BOUNDARY.test(c)) looseStart=next;
    i = next;
  }
  if (opening) note("unclosed-annotation-range", opening.start, source.length);
  emitText(source.length);
  return { source, format, segments, diagnostics };
}

// Shared public entry: defaults, then profile, then explicit overrides.
export function parseRuby(source,options={}) {
  const name=options.profile ?? "generic";
  return parse(source,name,null,resolveRules(name,options));
}

export function parseNarou(source) {
  return parseRuby(source,{profile:"narou"});
}

export function parseAozora(source) {
  return parseRuby(source,{profile:"aozora"});
}

// Explicit compatibility profile for the real JO/TAR caller contracts.
// No URL settings, hidden/enabled UI state or orthography logic belong here.
function normalizeLegacyMarkers(markers) {
  return {
    open:String(markers?.open ?? DEFAULT_RUBY_MARKERS.open).trim() || DEFAULT_RUBY_MARKERS.open,
    close:String(markers?.close ?? DEFAULT_RUBY_MARKERS.close).trim() || DEFAULT_RUBY_MARKERS.close
  };
}

export function parseLegacyRuby(source, markers=DEFAULT_RUBY_MARKERS, options={}) {
  return parse(String(source ?? ""), "legacy", {...options,markers:normalizeLegacyMarkers(markers)});
}

function legacySegments(result) {
  return result.segments.map(s => s.type==="text" ? {type:"text",text:s.raw} :
    {type:"ruby",text:result.source.slice(s.baseSpan.start,s.span.end),base:s.base,ruby:s.reading});
}

export function parseRubySegments(value, markers=DEFAULT_RUBY_MARKERS, options={}) {
  return legacySegments(parseLegacyRuby(value,markers,options));
}

export function normalizeNarouRubyText(value,options={}) {
  const result=parse(String(value ?? ""), "legacy", {...options,markers:DEFAULT_RUBY_MARKERS,normalizeOnly:true});
  return result.segments.map(s => s.type==="ruby" && s.notation==="implicit" ? "｜"+s.raw : s.raw).join("");
}

export function parseRenderableRubySegments(value,pageMarkers=DEFAULT_RUBY_MARKERS,options={}) {
  const primary=parseLegacyRuby(value,DEFAULT_RUBY_MARKERS,{
    ...options,allowLooseImplicitBase:options.allowLooseNarouImplicitBase===true
  });
  const markers=normalizeLegacyMarkers(pageMarkers);
  if(markers.open===DEFAULT_RUBY_MARKERS.open && markers.close===DEFAULT_RUBY_MARKERS.close) {
    return legacySegments(primary);
  }
  const segments=[];
  const push=s=>{
    const last=segments.at(-1);
    if(s.type==="text" && last?.type==="text") last.text+=s.text;
    else segments.push(s);
  };
  for(const s of primary.segments){
    if(s.type!=="text") {
      push({type:"ruby",text:primary.source.slice(s.baseSpan.start,s.span.end),base:s.base,ruby:s.reading});
      continue;
    }
    for(const page of parseRubySegments(s.raw,markers,{
      ...options,allowLooseImplicitBase:options.allowLoosePageImplicitBase===true
    })) push(page);
  }
  return segments;
}

export function hasRubySegments(segments) {
  return Array.isArray(segments) && segments.some(s=>s?.type==="ruby");
}

export { renderHtml, restoreOriginal };

export function convertNotation(result, target) {
  if (target !== "narou" && target !== "aozora") {
    throw new TypeError("target must be narou or aozora");
  }
  return convertParsedNotation(result, target, target === "narou" ? parseNarou : parseAozora, narouPairFits);
}
