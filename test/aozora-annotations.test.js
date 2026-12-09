import test from "node:test";
import assert from "node:assert/strict";
import {parseAozora as A, parseNarou as N, restoreOriginal} from "../src/index.js";
function check(source, expected, parser=A) {
  const result=parser(source);
  let at=0;
  for(const s of result.segments){
    assert.equal(s.span.start,at);
    assert.equal(s.raw,source.slice(at,s.span.end));
    at=s.span.end;
    if(s.type!=="text"){
      assert.equal(s.base,source.slice(s.baseSpan.start,s.baseSpan.end));
      assert.equal(s.reading,source.slice(s.readingSpan.start,s.readingSpan.end));
    }
  }
  assert.equal(at,source.length);
  assert.equal(restoreOriginal(result),source);
  const marked=result.segments.filter(s=>s.type!=="text");
  assert.deepEqual(marked.map(s=>[s.type,s.base,s.reading,s.side]),expected);
  return result;
}
const gaiji="※［＃二の字点、面区点番号1-2-22］";
const renji="※［＃「木＋靈」、第3水準1-86-29］子窓";
const defaultRuby=(base,reading)=>["ruby",base,reading,"default"];
const leftRuby=(base,reading)=>["ruby",base,reading,"left"];
const note=(base,reading,side="default")=>["note",base,reading,side];

test("Aozora gaiji iteration",()=>check("益"+gaiji+"《ますます》",[defaultRuby("益"+gaiji,"ますます")]));
test("Aozora gaiji+kanji",()=>check("水鉢を置いた"+renji+"《れんじまど》",[defaultRuby(renji,"れんじまど")]));
test("Aozora explicit gaiji",()=>check("｜"+renji+"《れんじまど》",[defaultRuby(renji,"れんじまど")]));
test("Aozora accent decomposition",()=>check(" 〔E'tude〕《エチュード》 ",[defaultRuby("〔E'tude〕","エチュード")]));
test("Aozora accent group is not an arbitrary bracketed phrase",()=>check("〔日本語〕《にほんご》",[]));
test("Aozora left-reference",()=>check("青空文庫［＃「青空文庫」の左に「あおぞらぶんこ」のルビ］",[leftRuby("青空文庫","あおぞらぶんこ")]));
test("Aozora right and left share parent span",()=>{
  const r=check("青空文庫《あおぞらぶんこ》［＃「青空文庫」の左に「aozora bunko」のルビ］",[defaultRuby("青空文庫","あおぞらぶんこ"),leftRuby("青空文庫","aozora bunko")]);
  const [a,b]=r.segments.filter(s=>s.type==="ruby");
  assert.deepEqual(a.baseSpan,b.baseSpan);
  assert.ok(b.span.start>=a.span.end);
});
test("Aozora left-range with gaiji",()=>check("［＃左にルビ付き］"+renji+"［＃左に「れんじまど」のルビ付き終わり］",[leftRuby(renji,"れんじまど")]));
test("Aozora margin note distinct from ruby",()=>check("吹喋［＃「喋」に「ママ」の注記］",[note("喋","ママ")]));
test("Aozora left note and right ruby",()=>check("大空文庫《あおぞらぶんこ》［＃「大空文庫」の左に「ママ」の注記］",[defaultRuby("大空文庫","あおぞらぶんこ"),note("大空文庫","ママ","left")]));
test("Aozora range note",()=>check("［＃注記付き］名"+gaiji+"［＃「（銘々）」の注記付き終わり］",[note("名"+gaiji,"（銘々）")]));
test("Aozora nested gaiji in note reading",()=>{
 const reading="本ト麟太郎※［＃コト、1-2-24］";
 check("［＃左に注記付き］勝安房守［＃左に「"+reading+"」の注記付き終わり］",[note("勝安房守",reading,"left")]);
});
test("Aozora gaiji in ordinary reading",()=>check("｜文字《"+gaiji+"》",[defaultRuby("文字",gaiji)]));
test("Aozora unmatched reference is preserved",()=>{
 const r=check("文字［＃「別字」の左に「べつじ」のルビ］",[]);
 assert.ok(r.diagnostics.some(x=>x.code==="unmatched-annotation-base"));
});
test("Aozora unclosed range is preserved",()=>{
 const r=check("［＃左にルビ付き］文字",[]);
 assert.ok(r.diagnostics.some(x=>x.code==="unclosed-annotation-range"));
});
test("Aozora non-ruby directive remains opaque",()=>check("文字［＃ルビの「《かんじ》」は底本では「かんし」］",[]));
test("Aozora mismatched close preserves raw",()=>{
 const r=check("［＃注記付き］文字［＃左に「よみ」のルビ付き終わり］",[]);
 assert.ok(r.diagnostics.some(x=>x.code==="unmatched-annotation-range"));
});
test("Narou ordinary parentheses do not swallow independent ruby",()=>check("漢字(注：学校《がっこう》)",[defaultRuby("学校","がっこう")],N));
test("Narou explicit base may contain parentheses",()=>check("｜括弧(含)文字《よみ》",[defaultRuby("括弧(含)文字","よみ")],N));
