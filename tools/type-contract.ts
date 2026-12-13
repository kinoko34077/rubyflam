// TypeScript consumer self-reference: no copied implementation or runtime dependency.
import {
  parseRuby, parseNarou, parseAozora, parseLegacyRuby, parseRubySegments, parseRenderableRubySegments,
  DEFAULT_RUBY_MARKERS, inspectRubyPairLimits, normalizeNarouRubyText, hasRubySegments,
  restoreOriginal, convertNotation, renderHtml
} from "rubyflam";
import type { ParseResult, Span, RubySegment, NoteSegment, LegacySegment, ConversionResult } from "rubyflam";

const n: ParseResult<"narou"> = parseNarou("漢字《かんじ》");
const a: ParseResult<"aozora"> = parseAozora("漢字《かんじ》");
const l: ParseResult<"legacy"> = parseLegacyRuby("漢字[かんじ]",{open:"[",close:"]"});
const g: ParseResult<"generic"> = parseRuby("[[rb:漢字 > English]]",{maxBaseLength:0});
const k: ParseResult<"kakuyomu"> = parseRuby("漢字《English》",{profile:"kakuyomu",maxRubyLength:0});
// @ts-expect-error profile names are closed
parseRuby("字",{profile:"unknown"});
for(const result of [n,a,l,g]){
  const restored: string = restoreOriginal(result);
  const conversion: ConversionResult = convertNotation(result,"aozora");
  const html: string = renderHtml(result).html;
  for(const segment of result.segments){
    const s: Span = segment.span;
    if(segment.type==="ruby"){ const ruby: RubySegment=segment; const reading: string=ruby.reading; }
    else if(segment.type==="note"){ const note: NoteSegment=segment; const side:"left"|"default"=note.side; }
    else {
      const raw: string=segment.raw;
      // @ts-expect-error text segments have no reading
      segment.reading;
    }
  }
}
const old: LegacySegment[]=parseRubySegments("漢字《かんじ》",DEFAULT_RUBY_MARKERS,{maxBaseLength:24});
const mixed: LegacySegment[]=parseRenderableRubySegments("かな交じり《かなまじり》",undefined,{allowLooseNarouImplicitBase:true});
const accepted: boolean=inspectRubyPairLimits("字","じ").accepted;
const norm: string=normalizeNarouRubyText("字《じ》");
const exists: boolean=hasRubySegments(old);
// @ts-expect-error source must be string
parseNarou(12);
// @ts-expect-error only official conversion destinations are accepted
convertNotation(a,"legacy");
// @ts-expect-error official parsers do not receive legacy options
parseNarou("字",{maxBaseLength:24});
// @ts-expect-error old markers are immutable
DEFAULT_RUBY_MARKERS.open="(";
// @ts-expect-error format-specific parse result is not a different mode
const wrong: ParseResult<"narou">=a;

// Rendering-only option; existing invocation remains valid.
renderHtml(n,{rubyOffsetPx:-2.5});
// @ts-expect-error offset is a numeric CSS-pixel value
renderHtml(n,{rubyOffsetPx:"2px"});

parseRuby("＠字[じ]",{additionalMarkers:[{open:"[",close:"]",explicitOnly:true}],additionalBaseMarkers:["＠"]});
renderHtml(g,{rubyFontSizePercent:75,rubyOffsetPx:-2});
// @ts-expect-error pair requires closing marker
parseRuby("字",{markers:[{open:"["}]});
