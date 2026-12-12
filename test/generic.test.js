import test from "node:test";
import assert from "node:assert/strict";
import {parseRuby,parseNarou,parseAozora,parseLegacyRuby,restoreOriginal,renderHtml,convertNotation} from "rubyflam";
const pairs=r=>r.segments.filter(s=>s.type==="ruby").map(s=>[s.base,s.reading]);
test("generic mixed syntax and exact UTF-16 source spans",()=>{
 const source="😀｜𠮷野《よしの》・漢字ABC123《English》・かな《仮名》・時々（ときどき）・|世界(世界語)・[[rb: pixiv > ピクシブ ]]・#漢字__かんじ__#";
 const r=parseRuby(source);
 assert.deepEqual(pairs(r),[["𠮷野","よしの"],["漢字ABC123","English"],["かな","仮名"],["時々","ときどき"],["世界","世界語"],["pixiv","ピクシブ"],["漢字","かんじ"]]);
 assert.equal(restoreOriginal(r),source);
 for(const s of r.segments){
  assert.equal(source.slice(s.span.start,s.span.end),s.raw);
  if(s.type==="ruby"){
   assert.equal(source.slice(s.baseSpan.start,s.baseSpan.end),s.base);
   assert.equal(source.slice(s.readingSpan.start,s.readingSpan.end),s.reading);
  }
 }
});
test("no fixed base or reading limits in generic, old limits retained",()=>{
 const base="漢".repeat(400),reading="あ".repeat(1000),source="｜"+base+"《"+reading+"》";
 const r=parseRuby(source,{maxBaseLength:0,maxRubyLength:0});
 assert.deepEqual(pairs(r),[[base,reading]]);
 assert.deepEqual(pairs(parseRuby(base+"《"+reading+"》",{maxBaseLength:0,maxRubyLength:0})),[[base,reading]]);
 assert.deepEqual(pairs(parseNarou(source)),[]);
 assert.equal(convertNotation(r,"narou").ok,false);
 assert.equal(convertNotation(r,"aozora").ok,true);
 assert.deepEqual(pairs(parseAozora(source)),[[base,reading]]);
});
test("generic escape, ordinary parentheses, emphasis and malformed tags",()=>{
 const source="漢字｜《読み》・|（説明）・漢字（English）・《《強調》》・[[rb:broken]]・#普通#・学校《がっこう》";
 const r=parseRuby(source);
 assert.deepEqual(pairs(r),[["学校","がっこう"]]);
 assert.equal(restoreOriginal(r),source);
 const html=renderHtml(r).html;
 assert.ok(html.startsWith("漢字《読み》・（説明）・漢字（English）・《《強調》》"));
 assert.ok(html.includes("#普通#"));
 assert.equal(convertNotation(r,"narou").ok,false);
});
test("generic Aozora annotations and HTML escaping",()=>{
 const r=parseRuby("青空《あおぞら》［＃「青空」の左に「sky」のルビ］");
 assert.deepEqual(pairs(r),[["青空","あおぞら"],["青空","sky"]]);
 assert.equal(convertNotation(r,"aozora").ok,true);
 const p=parseRuby("[[rb: <b>& > <img src=x> ]]");
 // A second > makes this tag ambiguous: keep it literal, never HTML.
 assert.equal(restoreOriginal(p),"[[rb: <b>& > <img src=x> ]]");
 assert.ok(!renderHtml(p).html.includes("<img"));
 const q=parseRuby("｜<b>&《<img src=x>》");
 assert.equal(pairs(q).length,1);
 assert.ok(!renderHtml(q).html.includes("<img"));
});
test("long malformed opener run retains source and does not swallow next valid tag",()=>{
 const source="[[rb:".repeat(20000)+"\n#".repeat(20000)+"\n[[rb:字 > じ]]";
 const r=parseRuby(source);
 assert.equal(restoreOriginal(r),source);
 assert.deepEqual(pairs(r),[["字","じ"]]);
 assert.deepEqual(pairs(parseLegacyRuby("[[rb:字 > じ]]")),[]);
});

test("generic recognizes explicit alternate brackets but not mathematical inequalities or ambiguous hash emphasis",()=>{
 const source="｜文字≪もじ≫・A≪B≫・#強調__・__#・[[rb:字 > じ]]";
 const r=parseRuby(source);
 assert.deepEqual(pairs(r),[["文字","もじ"],["字","じ"]]);
 assert.equal(restoreOriginal(r),source);
 assert.ok(renderHtml(r).html.includes("A≪B≫・#強調__・__#"));
 assert.ok(r.diagnostics.some(d=>d.code==="ambiguous-emphasis-tag"));
});
