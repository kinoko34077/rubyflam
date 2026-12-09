import test from "node:test";
import assert from "node:assert/strict";
import {parseRenderableRubySegments as R,normalizeNarouRubyText as normalize,parseLegacyRuby as L,parseNarou as N,parseAozora as A,restoreOriginal} from "rubyflam";
// Captured from a direct comparison with JO blob 24518621cb7816f8daee6bc67911a14bed74cac6.
// Retain only the changed boundary cases, not the entire old parser.
const configs=[
  [null,{}],
  [null,{"maxBaseLength":3,"maxRubyLength":4}],
  [null,{"allowLooseNarouImplicitBase":true}],
  [{"open":"(","close":")"},{}],
  [{"open":"(","close":")"},{"allowLooseNarouImplicitBase":true,"allowLoosePageImplicitBase":true}],
  [{"open":"[[","close":"]]"},{}]
];
const cases=[
  ["漢字《がんじ》",[[[0,1,2,3,4,5],[{"type":"ruby","text":"漢字《がんじ》","base":"漢字","ruby":"がんじ"}]]]],
  ["𠮷野《よしの》",[[[0,1,2,3,4,5],[{"type":"ruby","text":"𠮷野《よしの》","base":"𠮷野","ruby":"よしの"}]]]],
  ["😀漢字《かんじ》",[[[0,1,2,3,4,5],[{"type":"text","text":"😀"},{"type":"ruby","text":"漢字《かんじ》","base":"漢字","ruby":"かんじ"}]]]],
  ["｜😀漢字《よみ》",[[[0,1,2,3,4,5],[{"type":"ruby","text":"😀漢字《よみ》","base":"😀漢字","ruby":"よみ"}]]]],
  ["｜かな漢字《かんじ》",[[[0,2,3,4,5],[{"type":"ruby","text":"かな漢字《かんじ》","base":"かな漢字","ruby":"かんじ"}]],[[1],[{"type":"text","text":"｜かな"},{"type":"ruby","text":"漢字《かんじ》","base":"漢字","ruby":"かんじ"}]]]],
  ["｜前\n漢字《かんじ》",[[[0,2,3,4,5],[{"type":"ruby","text":"前\n漢字《かんじ》","base":"前\n漢字","ruby":"かんじ"}]],[[1],[{"type":"text","text":"｜前\n"},{"type":"ruby","text":"漢字《かんじ》","base":"漢字","ruby":"かんじ"}]]]],
  ["漢字《かん\nじ》",[[[0,1,2,3,4,5],[{"type":"text","text":"漢字《かん\nじ》"}]]]],
  ["｜漢字《かん\nじ》",[[[0,1,2,3,4,5],[{"type":"ruby","text":"漢字《かん\nじ》","base":"漢字","ruby":"かん\nじ"}]]]],
  ["漢字《未完\n学校《がっこう》",[[[0,1,2,3,4,5],[{"type":"text","text":"漢字《未完\n学校《がっこう》"}]]]],
  ["|長い漢字《よみ》",[[[0,2,3,4,5],[{"type":"ruby","text":"長い漢字《よみ》","base":"長い漢字","ruby":"よみ"}]],[[1],[{"type":"text","text":"|長い"},{"type":"ruby","text":"漢字《よみ》","base":"漢字","ruby":"よみ"}]]]],
  ["漢字《かんじ》\r\n学校《がっこう》",[[[0,1,2,3,4,5],[{"type":"ruby","text":"漢字《かんじ》","base":"漢字","ruby":"かんじ"},{"type":"text","text":"\r\n"},{"type":"ruby","text":"学校《がっこう》","base":"学校","ruby":"がっこう"}]]]]
];
test("legacy observed boundary parity except corrected Unicode corruption",()=>{
 for(const [input,groups] of cases) for(const [ids,expected] of groups) for(const id of ids){
  const [markers,options]=configs[id];
  assert.deepEqual(R(input,markers??undefined,options),expected,input);
  assert.equal(restoreOriginal(L(input,markers??undefined,options)),input);
 }
});
test("legacy normalizer does not double-insert a bar",()=>{
 const options={maxBaseLength:3,maxRubyLength:4};
 for(const source of ["｜かな漢字《かんじ》","|長い漢字《よみ》","漢字｜(かんじ)学校《がっこう》"]){assert.equal(normalize(source,options),source);}
});
test("legacy newline rule does not leak into official modes",()=>{
 const source="｜前\n漢字《かんじ》";
 assert.equal(L(source).segments.find(s=>s.type==="ruby").base,"前\n漢字");
 for(const p of [N,A])assert.equal(p(source).segments.find(s=>s.type==="ruby").base,"漢字");
});
