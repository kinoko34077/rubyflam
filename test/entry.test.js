import test from "node:test";
import assert from "node:assert/strict";
import {parseNarou,parseAozora,restoreOriginal,convertNotation,renderHtml} from "rubyflam";
test("package self-reference uses the actual ESM public entry",()=>{
 const r=parseNarou("｜漢字《かんじ》");
 assert.equal(restoreOriginal(r),"｜漢字《かんじ》");
 assert.equal(convertNotation(r,"aozora").ok,true);
 assert.equal(parseAozora("漢字《かんじ》").segments[0].reading,"かんじ");
 assert.ok(renderHtml(r).html.includes("<rt>かんじ</rt>"));
});
test("large repeated malformed accent opener retains all input",()=>{
 const source="〔".repeat(30000)+"学校《がっこう》";
 const r=parseAozora(source);
 assert.equal(restoreOriginal(r),source);
 assert.equal(r.segments.at(-1).base,"学校");
});
