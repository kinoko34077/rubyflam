// Output consumes the shared parser result. No second syntax recognizer.
export function restoreOriginal(result) {
  return result.segments.map(segment => segment.raw).join("");
}

const spanEqual = (a,b) => a.start === b.start && a.end === b.end;
// A complete inner bracket pair is sufficient for the conservative
// unresolved-markup diagnostic; do not rescan an unmatched prefix.
const aozoraMarkup = value => /※［＃|［＃|〔[^〔〕]*〕/u.test(value);
const diagnostic = (code,span) => ({code,span:{...span}});

// Meaning comparison deliberately ignores explicit-vs-implicit notation
// and source offsets that move when canonical delimiters are inserted.
function signature(result) {
  const parts = [];
  for (const s of result.segments) {
    if (s.type === "text") {
      const previous=parts.at(-1);
      if (previous?.[0] === "text") previous[1] += s.display ?? s.raw;
      else parts.push(["text",s.display ?? s.raw]);
    } else {
      parts.push([s.type,s.side,s.base,s.reading,
        s.notation === "annotation-reference" ? "reference" : "inline"]);
    }
  }
  return JSON.stringify(parts);
}

// Canonical ordinary ruby output is explicit full-width bar syntax.
// Conversion is transactional: no partial or lossy output on failure.
export function convertParsedNotation(result,target,parseTarget,narouPairFits) {
  const diagnostics = [...result.diagnostics];
  const chunks = [];
  let failed = false;
  for (const s of result.segments) {
    if (s.type === "text") {
      chunks.push(s.raw);
      if ((result.format === "aozora" || result.format === "generic") && target === "narou" && aozoraMarkup(s.raw)) {
        diagnostics.push(diagnostic("non-ruby-markup-preserved",s.span));
      }
      continue;
    }
    const ordinary = s.type === "ruby" && s.side === "default" &&
      s.notation !== "annotation-reference" && s.notation !== "annotation-range";
    if (!ordinary) {
      if (target === "aozora") {
        chunks.push(s.raw);
      } else {
        failed=true;
        diagnostics.push(diagnostic("target-annotation-unrepresentable",s.span));
      }
      continue;
    }
    if (target === "narou" && (result.format === "aozora" || result.format === "generic") &&
        (aozoraMarkup(s.base) || aozoraMarkup(s.reading))) {
      failed=true;
      diagnostics.push(diagnostic("target-gaiji-or-accent-unrepresentable",s.span));
      continue;
    }
    if (target === "narou" && !narouPairFits(s.base,s.reading)) {
      failed=true;
      diagnostics.push(diagnostic("target-length-limit",s.span));
      continue;
    }
    chunks.push("｜"+s.base+"《"+s.reading+"》");
  }
  if (!failed) {
    const text=chunks.join("");
    if (signature(parseTarget(text)) === signature(result)) {
      return {ok:true,format:target,text,diagnostics};
    }
    failed=true;
    diagnostics.push(diagnostic("target-reparse-mismatch",{start:0,end:result.source.length}));
  }
  return {ok:false,format:result.format,text:restoreOriginal(result),diagnostics};
}

const escapeHtml = value => value.replace(/[&<>"']/g,c=>({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
})[c]);

// Partition the displayed text, attaching backward-reference annotations to
// the parent they reference, not repeating that parent a second time.
function displayUnits(result,diagnostics) {
  const units=[];
  for(const s of result.segments) {
    if(s.type==="text") {
      units.push({kind:"text",raw:s.display ?? s.raw,span:s.span});
      continue;
    }
    if(s.notation!=="annotation-reference") {
      units.push({kind:"marked",base:s.base,baseSpan:s.baseSpan,marks:[s],span:s.span});
      continue;
    }
    const previous=units.at(-1);
    if(previous?.kind==="marked" && spanEqual(previous.baseSpan,s.baseSpan)) {
      previous.marks.push(s);
      previous.span={start:previous.span.start,end:s.span.end};
    } else if(previous?.kind==="text" && previous.span.end===s.span.start &&
      s.baseSpan.end===previous.span.end && s.baseSpan.start>=previous.span.start &&
      previous.raw.slice(s.baseSpan.start-previous.span.start)===s.base) {
      units.pop();
      const n=s.baseSpan.start-previous.span.start;
      if(n>0) units.push({kind:"text",raw:previous.raw.slice(0,n),
        span:{start:previous.span.start,end:s.baseSpan.start}});
      units.push({kind:"marked",base:s.base,baseSpan:s.baseSpan,marks:[s],
        span:{start:s.baseSpan.start,end:s.span.end}});
    } else {
      units.push({kind:"text",raw:s.raw,span:s.span});
      diagnostics.push(diagnostic("render-unmatched-reference",s.span));
    }
  }
  return units;
}

// Return a safe HTML fragment and explicit unresolved-feature diagnostics.
// User-controlled source can only appear as escaped text, never as markup.
// The left reading is nested on the opposite CSS ruby side; no full Aozora
// layout or gaiji glyph lookup is implied.
export function renderHtml(result, options = {}) {
  const diagnostics=[...result.diagnostics];
  // CSS pixels relative to the browser's normal ruby placement.
  // Negative values bring the reading inward; zero preserves the old HTML.
  const requested=options?.rubyOffsetPx;
  const offset=Number.isFinite(requested)?requested:0;
  if(requested!==undefined && !Number.isFinite(requested)) {
    diagnostics.push(diagnostic("invalid-ruby-offset",{start:0,end:result.source.length}));
  }
  const size=options?.rubyFontSizePercent;
  const validSize=typeof size==="number"&&Number.isFinite(size)&&size>=0;
  if(size!==undefined&&!validSize) diagnostics.push(diagnostic("invalid-ruby-font-size",{start:0,end:result.source.length}));
  const sizeStyle=validSize?' style="font-size:'+size+'%"':"";
  const chunks=[];
  for(const unit of displayUnits(result,diagnostics)) {
    if(unit.kind==="text") {
      chunks.push(escapeHtml(unit.raw));
      continue;
    }
    let html=escapeHtml(unit.base);
    const hasLeft=unit.marks.some(mark=>mark.side==="left");
    for(const s of unit.marks) {
      if((result.format==="aozora" || result.format==="generic") && (aozoraMarkup(s.base)||aozoraMarkup(s.reading))) {
        diagnostics.push(diagnostic("render-unresolved-aozora-markup",s.span));
      }
      const note=s.type==="note"?' data-rubyflam-kind="note"':"";
      // ruby-position inherits. When an opposite-side outer ruby encloses
      // a normal reading, pin that inner reading to the normal side.
      const side=s.side==="left"?' style="ruby-position:under"':
        hasLeft?' style="ruby-position:over"':"";
      // WebKit forces rt itself to position:static. Move its ordinary
      // inline text wrapper instead, leaving native ruby layout intact.
      const reading=escapeHtml(s.reading);
      const displaced=offset===0?reading:'<span style="position:relative;'+
        (s.side==="left"?"inset-block-start:":"inset-block-end:")+offset+'px">'+reading+"</span>";
      html="<ruby"+note+side+">"+html+"<rp>（</rp><rt"+sizeStyle+">"+
        displaced+"</rt><rp>）</rp></ruby>";
    }
    chunks.push(html);
  }
  return {html:chunks.join(""),diagnostics};
}
