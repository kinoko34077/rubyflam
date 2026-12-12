import test from "node:test";
import assert from "node:assert/strict";
import {parseRuby,parseNarou,parseAozora,restoreOriginal,renderHtml,convertNotation,RUBY_PROFILES} from "rubyflam";
const pairs=r=>r.segments.filter(s=>s.type==="ruby").map(s=>[s.base,s.reading]);
function check(source,options,want){
 const r=parseRuby(source,options);
 assert.deepEqual(pairs(r),want,JSON.stringify({source,options}));
 assert.equal(restoreOriginal(r),source);
 return r;
}
test("generic default sixty, independent zero override and Unicode code points",()=>{
 const base="𠮷".repeat(60),reading="あ".repeat(60);
 check("｜"+base+"《"+reading+"》",{},[[base,reading]]);
 for(const [b,r] of [[base+"字",reading],[base,reading+"あ"]]){
  const s="｜"+b+"《"+r+"》";
  assert.ok(check(s,{},[]).diagnostics.some(d=>d.code==="length-limit"));
  assert.equal(renderHtml(check(s,{},[])).html,s);
  check(s,{maxBaseLength:0,maxRubyLength:0},[[b,r]]);
 }
 check("｜漢字三《かんじ》",{maxBaseLength:2},[]);
 check("｜漢字三《かんじ》",{maxBaseLength:0,maxRubyLength:2},[]);
 check("｜漢字三《かんじ》",{maxBaseLength:0,maxRubyLength:3},[["漢字三","かんじ"]]);
 for(const v of [-1,1.5,Infinity,NaN,"20",null]) assert.throws(()=>parseRuby("字",{maxBaseLength:v}),RangeError);
 assert.throws(()=>parseRuby("字",{profile:"bad"}),RangeError);
 assert.ok(Object.isFrozen(RUBY_PROFILES.generic));
});
test("over-limit tags and annotations preserve source without shorter retry",()=>{
 for(const source of ["[[rb:漢字 > かんじ]]","#漢字__かんじ__#","漢字《かんじ》","｜漢字（かんじ）","｜漢字≪かんじ≫","漢字［＃「漢字」の左に「かんじ」のルビ］","［＃左にルビ付き］漢字［＃左に「かんじ」のルビ付き終わり］"]){
  const r=check(source,{maxBaseLength:1},[]);
  assert.ok(r.diagnostics.some(d=>d.code==="length-limit"),source);
  assert.equal(renderHtml(r).html,source.replaceAll(">","&gt;"));
  check(source,{maxBaseLength:0,maxRubyLength:0},[["漢字","かんじ"]]);
 }
});
test("Kakuyomu, Everystar and Novel Days share common rules, not generic union",()=>{
 for(const profile of ["kakuyomu","estar","noveldays"]){
  const opts={profile};
  check("漢字《English》",opts,[["漢字","English"]]);
  check("ABC《えー》",opts,[]);
  check("漢字（かんじ）",opts,[]);
  check("｜ABC《えー》",opts,[["ABC","えー"]]);
  check("[[rb:字 > じ]]",opts,[]);
  check("漢".repeat(21)+"《かんじ》",opts,[]);
  check("｜字《"+"あ".repeat(50)+"》",opts,[["字","あ".repeat(50)]]);
  check("｜字《"+"あ".repeat(51)+"》",opts,[]);
  assert.equal(renderHtml(check("漢字｜《よみ》",opts,[])).html,"漢字《よみ》");
 }
 check("｜字《A&B》",{profile:"noveldays"},[["字","A&B"]]);
 check("｜字《★》",{profile:"noveldays"},[]);
 check("｜字《★》",{profile:"estar"},[["字","★"]]);
});
test("conditional Narou and Hameln limits, overrides replace conditional limits",()=>{
 const s="｜字《"+"あ".repeat(20)+"》";
 check(s,{profile:"narou"},[["字","あ".repeat(20)]]);
 check(s,{profile:"narou",maxRubyLength:10},[]);
 check(s,{profile:"narou",maxRubyLength:0},[["字","あ".repeat(20)]]);
 const ascii="A".repeat(60);
 check("｜"+ascii+"《"+ascii+"》",{profile:"hameln"},[[ascii,ascii]]);
 check("｜"+ascii+"A《A》",{profile:"hameln"},[]);
 check("｜"+"漢".repeat(21)+"《A》",{profile:"hameln"},[]);
 check("漢字《かんじ》",{profile:"hameln"},[]);
 check("｜"+ascii+"《A》",{profile:"hameln",maxBaseLength:20},[]);
 check("｜"+ascii+"A《A》",{profile:"hameln",maxBaseLength:0},[[ascii+"A","A"]]);
});
test("remaining presets and explicit rule overrides",()=>{
 check("ABC123《English》",{profile:"novelup"},[["ABC123","English"]]);
 check("漢字（English）",{profile:"novelup"},[["漢字","English"]]);
 check("｜字《"+"あ".repeat(51)+"》",{profile:"novelup"},[]);
 check("[[rb:字 > じ]]",{profile:"pixiv"},[["字","じ"]]);
 check("｜字《じ》",{profile:"pixiv"},[]);
 for(const profile of ["note","novema"]){
  check("字《じ》",{profile},[]);
  check("|字《じ》",{profile},[["字","じ"]]);
 }
 check("漢字《かんじ》",{implicitBase:"none"},[]);
 check("漢字《English》",{implicitReading:"kana"},[]);
 check("漢字（かんじ）",{parentheses:"none"},[]);
 check("｜字《じ》",{angle:false},[]);
 check("[[rb:字 > じ]]",{pixiv:false},[]);
 check("|ABC《えー》",{halfwidthBar:false,implicitBase:"none"},[]);
 for(const source of ["時々《ときどき》","｜字《じ》","漢字（かんじ）","漢字｜(かんじ)","青空《あおぞら》［＃「青空」の左に「sky」のルビ］"]){
  assert.deepEqual(parseRuby(source,{profile:"narou"}),parseNarou(source));
  assert.deepEqual(parseRuby(source,{profile:"aozora"}),parseAozora(source));
 }
});

test("custom enabled annotation rules use the same semantic output path",()=>{
 const source="漢字［＃「漢字」の左に「かんじ」のルビ］";
 const r=check(source,{profile:"kakuyomu",annotations:true},[["漢字","かんじ"]]);
 assert.equal(convertNotation(r,"aozora").ok,true);
 assert.equal(convertNotation(r,"narou").ok,false);
 assert.ok(renderHtml(r).html.includes("ruby-position:under"));
});
