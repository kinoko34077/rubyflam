import test from "node:test";
import assert from "node:assert/strict";
import {parseNarou as N,parseAozora as A,convertNotation,restoreOriginal,renderHtml} from "../src/index.js";

const gaiji="※［＃二の字点、面区点番号1-2-22］";
const check=(p,input,target,expected)=>{
 const r=convertNotation(p(input),target);
 assert.equal(r.ok,true,JSON.stringify(r.diagnostics));
 assert.equal(r.text,expected);
 assert.equal(r.format,target);
};
const rejected=(p,input,target,code)=>{
 const r=convertNotation(p(input),target);
 assert.equal(r.ok,false);
 assert.equal(r.text,input);
 assert.ok(r.diagnostics.some(d=>d.code===code),JSON.stringify(r.diagnostics));
};
test("Narou to Aozora parentheses and half-width bar",()=>check(N,"漢字(かんじ)と|青歯《Bluetooth》","aozora","｜漢字《かんじ》と｜青歯《Bluetooth》"));
test("Aozora to Narou Latin and hiragana base",()=>check(A," Latin《ラテン》ひらがな《ヒラガナ》","narou"," ｜Latin《ラテン》｜ひらがな《ヒラガナ》"));
test("canonical same-format conversion",()=>check(N,"漢字《かんじ》","narou","｜漢字《かんじ》"));
test("canonical Aozora with both-side annotations",()=>check(A,"青空文庫《あおぞらぶんこ》［＃「青空文庫」の左に「aozora」のルビ］","aozora","｜青空文庫《あおぞらぶんこ》［＃「青空文庫」の左に「aozora」のルビ］"));
test("canonical Aozora range note stays lossless",()=>{
 const s="［＃注記付き］名"+gaiji+"［＃「（銘々）」の注記付き終わり］";
 check(A,s,"aozora",s);
});
test("Aozora overlength rejects entire conversion",()=>rejected(A,"漢字《かんじ》"+"漢".repeat(11)+"《か》","narou","target-length-limit"));
test("Aozora left ruby rejects cross conversion",()=>rejected(A,"漢字《かんじ》［＃「漢字」の左に「kanji」のルビ］","narou","target-annotation-unrepresentable"));
test("Aozora note rejects cross conversion",()=>rejected(A,"誤字［＃「誤字」に「ママ」の注記］","narou","target-annotation-unrepresentable"));
test("Aozora gaiji rejects cross conversion",()=>rejected(A,"益"+gaiji+"《ますます》","narou","target-gaiji-or-accent-unrepresentable"));
test("Aozora accent rejects cross conversion",()=>rejected(A,"〔E'tude〕《エチュード》","narou","target-gaiji-or-accent-unrepresentable"));
test("target reparse detects plain text becoming ruby",()=>rejected(A,"漢字(かんじ)","narou","target-reparse-mismatch"));
test("target reparse detects narou-invalid symbols",()=>rejected(A,"｜A&B《えー》","narou","target-reparse-mismatch"));
test("non-ruby directive is preserved and signalled",()=>{
 const s="文字［＃「文字」は太字］";
 const r=convertNotation(A(s),"narou");
 assert.equal(r.ok,true);
 assert.equal(r.text,s);
 assert.ok(r.diagnostics.some(d=>d.code==="non-ruby-markup-preserved"));
});
test("HTML normal ruby",()=>{
 const r=renderHtml(N("前｜漢字《かんじ》後"));
 assert.equal(r.html,"前<ruby>漢字<rp>（</rp><rt>かんじ</rt><rp>）</rp></ruby>後");
});
test("HTML escapes input in text, base and reading",()=>{
 const r=renderHtml(A("<script>alert(1)</script>｜<b>&《<img src=x onerror=evil()>》"));
 assert.ok(!r.html.includes("<script>"));
 assert.ok(!r.html.includes("<img"));
 assert.ok(!r.html.includes("<b>"));
 assert.ok(r.html.includes("&lt;img src=x onerror=evil()&gt;"));
 assert.ok(r.html.includes("&amp;"));
});
test("HTML both-side ruby does not duplicate parent",()=>{
 const r=renderHtml(A("青空文庫《あおぞらぶんこ》［＃「青空文庫」の左に「aozora」のルビ］"));
 assert.equal(r.html,'<ruby style="ruby-position:under"><ruby style="ruby-position:over">青空文庫<rp>（</rp><rt>あおぞらぶんこ</rt><rp>）</rp></ruby><rp>（</rp><rt>aozora</rt><rp>）</rp></ruby>');
 assert.equal(r.diagnostics.length,0);
});
test("HTML left-only reference retains prefix",()=>{
 const r=renderHtml(A("前漢字［＃「漢字」の左に「kanji」のルビ］後"));
 assert.equal(r.html,'前<ruby style="ruby-position:under">漢字<rp>（</rp><rt>kanji</rt><rp>）</rp></ruby>後');
});
test("HTML margin note preserves semantic kind",()=>{
 const r=renderHtml(A("誤字［＃「字」に「ママ」の注記］"));
 assert.ok(r.html.includes('誤<ruby data-rubyflam-kind="note">字'));
 assert.ok(r.html.includes("<rt>ママ</rt>"));
});
test("HTML gaiji remains literal with diagnostic",()=>{
 const r=renderHtml(A("益"+gaiji+"《ますます》"));
 assert.ok(r.html.includes(gaiji));
 assert.ok(r.diagnostics.some(d=>d.code==="render-unresolved-aozora-markup"));
});
test("HTML and canonical conversion do not change original parse result",()=>{
 const s="😀｜漢字《かんじ》";
 const r=N(s), before=JSON.stringify(r);
 renderHtml(r);convertNotation(r,"aozora");
 assert.equal(JSON.stringify(r),before);
 assert.equal(restoreOriginal(r),s);
});
test("invalid target",()=>assert.throws(()=>convertNotation(N("字"),"html"),TypeError));

test("HTML ruby offset preserves zero and supports signed finite values",()=>{
 const p=N("漢字《かんじ》"),before=JSON.stringify(p);
 assert.deepEqual(renderHtml(p,{rubyOffsetPx:0}),renderHtml(p));
 for(const n of [-3.5,5]){
  const out=renderHtml(p,{rubyOffsetPx:n});
  assert.ok(out.html.includes('<rt><span style="position:relative;inset-block-end:'+n+'px">かんじ</span></rt>'));
  assert.equal(JSON.stringify(p),before);
 }
});
test("HTML ruby offset moves opposite-side notes in their own outward direction",()=>{
 const p=A("漢字《かんじ》［＃「漢字」の左に「ママ」の注記］");
 const html=renderHtml(p,{rubyOffsetPx:-2}).html;
 assert.ok(html.includes('inset-block-end:-2px'));
 assert.ok(html.includes('inset-block-start:-2px'));
 assert.ok(html.includes('data-rubyflam-kind="note"'));
});
test("offset wrapper still escapes the reading and preserves parse data",()=>{
 const p=A("｜漢字《<img src=x onerror=evil()>》"),before=JSON.stringify(p);
 const out=renderHtml(p,{rubyOffsetPx:4});
 assert.ok(out.html.includes('<rt><span style="position:relative;inset-block-end:4px">&lt;img'));
 assert.ok(!out.html.includes("<img"));
 assert.equal(JSON.stringify(p),before);
});
test("Invalid offset does not inject styles or discard output",()=>{
 const p=N("漢字《かんじ》");
 for(const n of [NaN,Infinity,-Infinity,null,"1; color:red",{},true]){
  const out=renderHtml(p,{rubyOffsetPx:n});
  assert.equal(out.html,renderHtml(p).html);
  assert.ok(out.diagnostics.some(d=>d.code==="invalid-ruby-offset"));
 }
});

test("Narou conversion and parser use the same extended kana limit",()=>{
  for(const n of [11,20]){
    const kana="か".repeat(n),input="漢字《"+kana+"》";
    check(A,input,"narou","｜"+input);
    check(N,input,"narou","｜"+input);
  }
  rejected(A,"漢字《"+"か".repeat(21)+"》","narou","target-length-limit");
  rejected(A,"漢字《"+"A".repeat(11)+"》","narou","target-length-limit");
});
