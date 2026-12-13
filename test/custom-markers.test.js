import test from "node:test";
import assert from "node:assert/strict";
import {parseRuby,parseLegacyRuby,restoreOriginal,renderHtml,convertNotation} from "../src/index.js";
const pairs=r=>r.segments.filter(s=>s.type==="ruby").map(s=>[s.base,s.reading]);
test("add multiple literal pairs and multichar parent markers without changing defaults",()=>{
 const opts={additionalMarkers:[{open:"[",close:"]"},{open:"<<",close:">>",explicitOnly:true}],additionalBaseMarkers:["@@","@"]};
 const s="@@😀字[じ]・@かな<<英語>>・漢字《かんじ》・字<<じ>>";
 const r=parseRuby(s,opts);
 assert.deepEqual(pairs(r),[["😀字","じ"],["かな","英語"],["漢字","かんじ"]]);
 assert.equal(restoreOriginal(r),s);
 for(const x of r.segments){assert.equal(s.slice(x.span.start,x.span.end),x.raw);if(x.type==="ruby"){assert.equal(s.slice(x.baseSpan.start,x.baseSpan.end),x.base);assert.equal(s.slice(x.readingSpan.start,x.readingSpan.end),x.reading)}}
 assert.deepEqual(pairs(parseRuby("字《じ》")), [["字","じ"]]);
});
test("replacement and empty lists, longest opener and suppression",()=>{
 const opts={markers:[{open:"[",close:"]"},{open:"[[",close:"]]"}],baseMarkers:["@@"]};
 assert.deepEqual(pairs(parseRuby("@@かな[[かな]]・字[じ]・字《じ》",opts)),[["かな","かな"],["字","じ"]]);
 const s="@@[読み]";const r=parseRuby(s,opts);
 assert.equal(renderHtml(r).html,"[読み]");assert.equal(restoreOriginal(r),s);
 assert.deepEqual(pairs(parseRuby("字《じ》", {markers:[]})),[]);
 assert.deepEqual(pairs(parseRuby("｜かな《かな》", {baseMarkers:[],implicitBase:"none"})),[]);
});
test("custom marker limits, conflict, invalid inputs and legacy isolated",()=>{
 const o={additionalMarkers:[{open:"[",close:"]"}],maxBaseLength:2,maxRubyLength:2};
 assert.deepEqual(pairs(parseRuby("漢字[よみ]・漢字語[よみ]・字[よみか]",o)),[["漢字","よみ"]]);
 for(const x of [{markers:[{open:"",close:"]"}]},{markers:[{open:"[",close:"\n"}]},{additionalMarkers:[{open:"《",close:"]"}]},{baseMarkers:["《"]},{additionalMarkers:[{open:"[[rb:",close:"]"}]}])assert.throws(()=>parseRuby("字",x));
 assert.deepEqual(pairs(parseLegacyRuby("漢字[かんじ]",{open:"[",close:"]"})),[["漢字","かんじ"]]);
 assert.deepEqual(pairs(parseRuby("字[じ]")),[]);
 assert.equal(convertNotation(parseRuby("字[じ]",o),"aozora").text,"｜字《じ》");
});
test("ruby size and signed offset independent, no injected CSS",()=>{
 const r=parseRuby("字《じ》");
 assert.equal(renderHtml(r).html,"<ruby>字<rp>（</rp><rt>じ</rt><rp>）</rp></ruby>");
 const h=renderHtml(r,{rubyFontSizePercent:75,rubyOffsetPx:-2}).html;
 assert.ok(h.includes('<rt style="font-size:75%"><span style="position:relative;inset-block-end:-2px">'));
 for(const size of [-1,Infinity,"50%;color:red",null]){
  const out=renderHtml(r,{rubyFontSizePercent:size});assert.equal(out.html,renderHtml(r).html);assert.ok(out.diagnostics.some(x=>x.code==="invalid-ruby-font-size"));
 }
});
