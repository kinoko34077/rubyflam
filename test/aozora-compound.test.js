import test from "node:test";
import assert from "node:assert/strict";
import {parseAozora as A,parseNarou,parseLegacyRuby,restoreOriginal,renderHtml,convertNotation} from "rubyflam";

const marked=r=>r.segments.filter(s=>s.type!=="text");
function checked(source,parser=A){
  const r=parser(source);
  let at=0;
  for(const s of r.segments){
    assert.equal(s.span.start,at);
    assert.equal(s.raw,source.slice(at,s.span.end));
    at=s.span.end;
    if(s.type!=="text"){
      assert.equal(s.base,source.slice(s.baseSpan.start,s.baseSpan.end));
      assert.equal(s.reading,source.slice(s.readingSpan.start,s.readingSpan.end));
    }
  }
  assert.equal(at,source.length);
  assert.equal(restoreOriginal(r),source);
  return r;
}
const sigma="※［＃ギリシア小文字ファイナルSIGMA、1-6-57］";
const sign="※［＃感嘆符二つ、1-8-75］";
const unknown="※［＃不明記号、1-2-1］";
test("Aozora gaiji classification distinguishes Greek from Han",()=>{
  const r=checked("語λογο"+sigma+"《ロゴス》");
  assert.equal(marked(r)[0]?.base,"λογο"+sigma);
  assert.equal(marked(r).length,1);
});
test("Aozora special punctuation does not join a Han parent",()=>{
  const r=checked("漢字"+sign+"《かんじ》");
  assert.equal(marked(r).length,0);
  assert.equal(marked(checked("漢字"+sign+"次《つぎ》"))[0]?.base,"次");
});
test("Aozora unknown gaiji is not guessed as a Han character",()=>{
  const r=checked("漢字"+unknown+"《かんじ》");
  assert.equal(marked(r).length,0);
  assert.ok(r.diagnostics.some(d=>d.code==="unclassified-gaiji"));
  const explicit=checked("｜漢字"+unknown+"《かんじ》");
  assert.equal(marked(explicit)[0]?.base,"漢字"+unknown);
  assert.ok(renderHtml(explicit).diagnostics.some(d=>d.code==="render-unresolved-aozora-markup"));
});
test("Aozora Unicode gaiji classification uses scalar, not guessed glyph",()=>{
  const han="※［＃「口＋世」、U+546D、135-7］";
  assert.equal(marked(checked("漢"+han+"《よみ》"))[0]?.base,"漢"+han);
  const kana="※［＃特殊仮名、U+30F7、135-7］";
  assert.equal(marked(checked("漢カ"+kana+"《よみ》"))[0]?.base,"カ"+kana);
  const invalid="※［＃不明、U+D800、135-7］";
  assert.equal(marked(checked("漢"+invalid+"《よみ》")).length,0);
});
test("Aozora references never attach to text inside an opaque directive",()=>{
  // The nested directive is balanced, so this reaches the reference resolver.
  // A lone quoted closing bracket is instead rejected as malformed syntax.
  const r=checked("漢字［＃見出し］［＃「［＃見出し］」の左に「よみ」のルビ］");
  assert.equal(marked(checked("漢字［＃見出し］［＃「］」の左に「よみ」のルビ］")).length,0);
  assert.equal(marked(r).length,0);
  assert.ok(r.diagnostics.some(d=>d.code==="unmatched-annotation-base"));
});
test("Aozora nested annotation ranges do not manufacture a third inner parent",()=>{
  const open="［＃注記付き］", close="［＃「ママ」の注記付き終わり］";
  const source=open+"甲"+open+"乙"+open+"丙"+close+"丁"+close+"戊"+close+" "+open+"独立"+close;
  const r=checked(source);
  assert.deepEqual(marked(r).map(s=>s.base),["独立"]);
  assert.ok(r.diagnostics.some(d=>d.code==="nested-annotation-range"));
  assert.ok(r.diagnostics.some(d=>d.code==="overlapping-annotation-range"));
});
test("Aozora opaque layout inside a range remains literal, not a ruby parent",()=>{
  const source="［＃注記付き］字［＃太字］句［＃「ママ」の注記付き終わり］";
  const r=checked(source);
  assert.equal(marked(r).length,0);
  assert.ok(r.diagnostics.some(d=>d.code==="unsupported-annotation-in-range"));
  assert.equal(renderHtml(r).html,source);
});
test("Aozora overlapping range with independent ruby preserves both scopes without fabricated range",()=>{
  const source="［＃左にルビ付き］漢字《かんじ》［＃左に「kanji」のルビ付き終わり］";
  const r=checked(source);
  assert.deepEqual(marked(r).map(s=>[s.base,s.reading]),[["漢字","かんじ"]]);
  assert.ok(r.diagnostics.some(d=>d.code==="overlapping-annotation-range"));
  assert.ok(renderHtml(r).html.includes("［＃左にルビ付き］"));
});
test("Aozora documented two-sided mark and gaiji range remain accepted",()=>{
  const r=checked("漢字《かんじ》［＃「漢字」の左に「ママ」の注記］");
  const [right,left]=marked(r);
  assert.deepEqual(right.baseSpan,left.baseSpan);
  assert.equal(left.type,"note");
  const gaiji="※［＃「木＋靈」、第3水準1-86-29］子窓";
  assert.equal(marked(checked("［＃左にルビ付き］"+gaiji+"［＃左に「れんじまど」のルビ付き終わり］"))[0]?.base,gaiji);
});
test("Aozora-only gaiji handling does not change other profiles",()=>{
  for(const parser of [parseNarou,parseLegacyRuby]){
    const r=checked("語λογο"+sigma+"《ロゴス》",parser);
    assert.equal(marked(r).length,0);
    assert.equal(r.diagnostics.some(d=>d.code==="unclassified-gaiji"),false);
  }
});
test("mixed long-text parse, restore, render and canonicalize",()=>{
  const pattern="前漢字《かんじ》後。";
  const source=pattern.repeat(10000);
  const start=performance.now();
  const r=checked(source);
  assert.equal(marked(r).length,10000);
  const html=renderHtml(r);
  assert.ok(html.html.includes("<ruby>"));
  const converted=convertNotation(r,"aozora");
  assert.equal(converted.ok,true);
  assert.equal(converted.text,"｜前漢字《かんじ》後。".repeat(10000));
  console.log("mixed long text: "+source.length+" UTF-16 units, parse+assert+render+convert "+(performance.now()-start).toFixed(2)+" ms");
});
