import test from "node:test";
import assert from "node:assert/strict";
import {
  parseNarou,parseAozora,parseLegacyRuby,parseRubySegments,parseRenderableRubySegments,
  normalizeNarouRubyText,inspectRubyPairLimits,hasRubySegments,restoreOriginal
} from "rubyflam";

// Representative assertions from TAR tools/verify_runtime.js verifyRubySharedBehavior.
// Blob 5a7737964cc94afb4a955bb62ae4e6923a9b4fcb; URL settings are consumer-owned.
const ruby=(base,reading,open="《",close="》")=>({type:"ruby",text:base+open+reading+close,base,ruby:reading});
const text=text=>({type:"text",text});
const R=parseRenderableRubySegments;
test("legacy implicit and explicit",()=>{
  const expected=[ruby("山田太郎","やまだたろう")];
  assert.deepEqual(R("山田太郎《やまだたろう》"),expected);
  assert.deepEqual(R("｜山田太郎《やまだたろう》"),expected);
});
test("legacy page markers",()=>{
  assert.deepEqual(R("漢字(かんじ)",{open:"(",close:")"}),[ruby("漢字","かんじ","(",")")]);
  assert.deepEqual(R("漢字[[かんじ]]",{open:"[[",close:"]]"}),[ruby("漢字","かんじ","[[","]]")]);
  assert.deepEqual(R("漢字[かんじ]",{open:"[",close:"]"}),[ruby("漢字","かんじ","[","]")]);
});
test("legacy primary recognition wins before page marker pass",()=>{
  assert.deepEqual(R("漢字《かんじ》学校(がっこう)",{open:"(",close:")"}),[
    ruby("漢字","かんじ"),ruby("学校","がっこう","(",")")
  ]);
  assert.deepEqual(R("｜括弧(含)《かっこ》",{open:"(",close:")"}),[ruby("括弧(含)","かっこ")]);
});
test("legacy loose mode and independent page options",()=>{
  const source="かな交じり《かなまじり》";
  assert.deepEqual(R(source),[text(source)]);
  assert.deepEqual(R(source,undefined,{allowLooseNarouImplicitBase:true}),[ruby("かな交じり","かなまじり")]);
  assert.deepEqual(R("かな交じり(かなまじり)",{open:"(",close:")"},{allowLoosePageImplicitBase:true}),[
    ruby("かな交じり","かなまじり","(",")")
  ]);
  assert.deepEqual(R("青歯《Bluetooth》",undefined,{allowLooseNarouImplicitBase:true}),[text("青歯《Bluetooth》")]);
});
test("legacy independent limits",()=>{
  const s="｜青歯《Bluetooth》";
  assert.deepEqual(R(s,undefined,{maxBaseLength:10,maxRubyLength:10}),[ruby("青歯","Bluetooth")]);
  assert.deepEqual(R(s,undefined,{maxBaseLength:10,maxRubyLength:8}),[text(s)]);
  assert.deepEqual(inspectRubyPairLimits("青歯","Bluetooth",{maxBaseLength:10,maxRubyLength:10}),{
    baseLength:2,rubyLength:9,maxBaseLength:10,maxRubyLength:10,baseWithinLimit:true,rubyWithinLimit:true,accepted:true
  });
  const loose="かな交じり《かなまじり》";
  assert.deepEqual(R(loose,undefined,{allowLooseNarouImplicitBase:true,maxBaseLength:2,maxRubyLength:24}),[text(loose)]);
  const long="｜"+"漢".repeat(24)+"《"+"か".repeat(24)+"》";
  assert.equal(R(long,undefined,{maxBaseLength:24,maxRubyLength:24})[0].type,"ruby");
  assert.equal(parseNarou(long).segments[0].type,"text");
});
test("legacy strict suffix precedes loose range",()=>{
  assert.deepEqual(R("かな漢字《かんじ》",undefined,{allowLooseNarouImplicitBase:true}),[text("かな"),ruby("漢字","かんじ")]);
});
test("legacy old normalizer remains separate from the lossless parser",()=>{
  assert.equal(normalizeNarouRubyText("前の漢字《かんじ》｜字《じ》"),"前の｜漢字《かんじ》｜字《じ》");
  assert.equal(normalizeNarouRubyText("かな交じり《かなまじり》",{allowLooseImplicitBase:true}),"｜かな交じり《かなまじり》");
  assert.equal(normalizeNarouRubyText("青歯《Bluetooth》"),"青歯《Bluetooth》");
});
test("legacy default does not adopt Narou parentheses automatically",()=>{
  assert.deepEqual(parseRubySegments("漢字(かんじ)"),[text("漢字(かんじ)")]);
  assert.equal(parseNarou("漢字(かんじ)").segments[0].type,"ruby");
  assert.equal(parseAozora("漢字(かんじ)").segments[0].type,"text");
});
test("legacy never reproduces JO surrogate corruption",()=>{
  const source="😀｜𠮷野[[よしの]]";
  const result=parseLegacyRuby(source,{open:"[[",close:"]]"});
  assert.equal(restoreOriginal(result),source);
  assert.deepEqual(result.segments[1].baseSpan,{start:3,end:6});
  assert.deepEqual(parseRubySegments("😀漢字《かんじ》"),[text("😀"),ruby("漢字","かんじ")]);
});
test("legacy official symbol and length restrictions do not leak",()=>{
  assert.deepEqual(R("｜A&B《x》"),[ruby("A&B","x")]);
  assert.equal(parseNarou("｜A&B《x》").segments[0].type,"text");
  assert.equal(hasRubySegments(R("漢字《かんじ》")),true);
  assert.equal(hasRubySegments([]),false);
  assert.equal(hasRubySegments(null),false);
});
test("legacy malformed and multichar delimiters preserve exact source",()=>{
  const markers={open:"[[",close:"]]"};
  for(const source of ["｜字[[じ", "字[[じ]]字[[", "😀字[[じ]]", "｜字[[a]]",""]){
    const p=parseLegacyRuby(source,markers);
    assert.equal(restoreOriginal(p),source);
    for(const s of p.segments) assert.equal(source.slice(s.span.start,s.span.end),s.raw);
  }
});
