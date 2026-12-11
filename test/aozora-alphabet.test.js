import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAozora, parseNarou, parseLegacyRuby, restoreOriginal, convertNotation, renderHtml } from "../src/index.js";

// Synthetic fixtures based on Aozora input manual §§4-1, 5, 6 and
// annotation/external_character.html + accent_separation.html.
for (const [base, reading] of [
  ["ΛΟΓΟΣ","ロゴス"],
  ["слово","スローヴォ"],
  ["Dr.Watson","ワトソン"],
  ["A-B","エービー"],
  ["ＡＴ＆Ｔ","エーティー"],
  ["A・B","エービー"],
  ["〔a_〕","アー"],
  ["〔cafe'〕","カフェ"],
  ["pre〔a_〕fix","プレフィックス"],
]) {
  test("Aozora alphabet/accents: "+base,()=>{
    const source="前 "+base+"《"+reading+"》 後";
    const result=parseAozora(source);
    const ruby=result.segments.find(s=>s.type==="ruby");
    assert.equal(ruby?.base,base);
    assert.equal(ruby?.reading,reading);
    assert.equal(source.slice(ruby.baseSpan.start,ruby.baseSpan.end),base);
    assert.equal(restoreOriginal(result),source);
  });
}

test("Aozora explicit scope for multiword accent range",()=>{
  const base="〔Une cafe' phrase.〕";
  const source="｜"+base+"《よみ》";
  assert.equal(parseAozora(source).segments.find(s=>s.type==="ruby")?.base,base);
  assert.equal(restoreOriginal(parseAozora(source)),source);
  const implicit=base+"《よみ》";
  assert.equal(parseAozora(implicit).segments.some(s=>s.type==="ruby"),false);
  assert.equal(restoreOriginal(parseAozora(implicit)),implicit);
});

test("ordinary brackets and whitespace are not absorbed as implicit alphabet parent",()=>{
  for(const source of ["〔ABC〕《よみ》","ABC.《よみ》"]){
    assert.equal(parseAozora(source).segments.some(s=>s.type==="ruby"),false);
    assert.equal(restoreOriginal(parseAozora(source)),source);
  }
  assert.equal(parseAozora("one two《よみ》").segments.find(s=>s.type==="ruby")?.base,"two");
});

test("Aozora-specific recognition leaves Narou and legacy profiles isolated",()=>{
  for(const source of ["ΛΟΓΟΣ《ロゴス》","〔a_〕《アー》"]){
    for(const parse of [parseNarou,parseLegacyRuby]){
      const result=parse(source);
      assert.equal(result.segments.some(s=>s.type==="ruby"),false);
      assert.equal(restoreOriginal(result),source);
    }
  }
});

test("Aozora joins alphabet punctuation without changing the legacy contract",()=>{
  const source="Dr.Watson《ワトソン》";
  assert.equal(parseAozora(source).segments.find(s=>s.type==="ruby")?.base,"Dr.Watson");
  assert.equal(parseNarou(source).segments.find(s=>s.type==="ruby")?.base,"Watson");
  assert.equal(parseLegacyRuby(source).segments.some(s=>s.type==="ruby"),false);
  for(const parse of [parseAozora,parseNarou,parseLegacyRuby]){
    assert.equal(restoreOriginal(parse(source)),source);
  }
});

test("unresolved accent range preserves conversion and render boundary",()=>{
  const source="〔a_〕《アー》";
  const result=parseAozora(source);
  const converted=convertNotation(result,"narou");
  assert.equal(converted.ok,false);
  assert.equal(converted.text,source);
  assert.ok(converted.diagnostics.some(d=>d.code==="target-gaiji-or-accent-unrepresentable"));
  assert.ok(renderHtml(result).diagnostics.some(d=>d.code==="render-unresolved-aozora-markup"));
});

test("100k malformed openers plus ruby: preserve source and complete conversion",()=>{
  const source="〔".repeat(100000)+"漢字《よみ》";
  const start=performance.now();
  const result=parseAozora(source);
  const converted=convertNotation(result,"narou");
  assert.equal(restoreOriginal(result),source);
  assert.equal(converted.ok,true);
  assert.equal(converted.text,"〔".repeat(100000)+"｜漢字《よみ》");
  assert.equal(renderHtml(result).html.startsWith("〔".repeat(100000)),true);
  console.log("100k malformed openers: parse+convert+render "+(performance.now()-start).toFixed(2)+" ms");
});
