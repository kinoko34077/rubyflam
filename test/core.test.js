import test from "node:test";
import assert from "node:assert/strict";
import { parseNarou, parseAozora, restoreOriginal } from "../src/index.js";

const N = parseNarou, A = parseAozora;
const check = (parser, source, expected) => {
  const result = parser(source);
  assert.equal(result.source, source);
  let at = 0;
  for (const item of result.segments) {
    assert.equal(item.span.start, at);
    assert.ok(item.span.end > at);
    assert.equal(source.slice(item.span.start, item.span.end), item.raw);
    at = item.span.end;
    if (item.type === "ruby") {
      assert.equal(source.slice(item.baseSpan.start, item.baseSpan.end), item.base);
      assert.equal(source.slice(item.readingSpan.start, item.readingSpan.end), item.reading);
    }
  }
  assert.equal(at, source.length);
  assert.equal(restoreOriginal(result), source);
  assert.deepEqual(result.segments.filter(s => s.type === "ruby").map(s => [s.base, s.reading]), expected);
  return result;
};
const cases = [
  ["N-explicit",N,"私は｜山田太郎《やまだたろう》です。",[["山田太郎","やまだたろう"]]],
  ["N-half-bar",N,"|青歯《Bluetooth》",[["青歯","Bluetooth"]]],
  ["N-implicit",N,"私は山田太郎《やまだたろう》です。",[["山田太郎","やまだたろう"]]],
  ["N-implicit-non-kana",N,"青歯《Bluetooth》",[]],
  ["N-half-paren",N,"漢字(かんじ)",[["漢字","かんじ"]]],
  ["N-full-paren",N,"漢字（かんじ）",[["漢字","かんじ"]]],
  ["N-suppress",N,"漢字｜(かんじ)学校《がっこう》",[["学校","がっこう"]]],
  ["N-suppress-full",N,"漢字｜（かんじ）",[]],
  ["N-limit-10",N,"漢".repeat(10)+"《"+"か".repeat(10)+"》",[["漢".repeat(10),"か".repeat(10)]]],
  ["N-limit-base-11",N,"漢".repeat(11)+"《か》",[]],
  ["N-limit-reading-11-kana",N,"｜漢字《"+"か".repeat(11)+"》",[["漢字","か".repeat(11)]]],
  ["N-limit-reading-20-kana",N,"｜漢字《"+"か".repeat(20)+"》",[["漢字","か".repeat(20)]]],
  ["N-limit-reading-21-kana",N,"｜漢字《"+"か".repeat(21)+"》",[]],
  ["N-limit-reading-11-non-kana",N,"｜漢字《"+"A".repeat(11)+"》",[]],
  ["N-latin-paren",N,"ＡＢ（えーびー）",[["ＡＢ","えーびー"]]],
  ["N-mixed-paren",N,"漢字Ａ（よみ）",[["漢字Ａ","よみ"]]],
  ["N-mixed-paren-2",N,"AB漢字（よみ）",[["AB漢字","よみ"]]],
  ["N-latin-angle",N,"ABC《えー》",[["ABC","えー"]]],
  ["N-iteration-paren",N,"時々（ときどき）",[]],
  ["N-iteration-explicit",N,"｜時々《ときどき》",[["時々","ときどき"]]],
  ["N-iteration-explicit-paren",N,"｜時々（ときどき）",[["時々","ときどき"]]],
  ["N-explicit-paren-20",N,"｜123（"+"か".repeat(20)+"）",[["123","か".repeat(20)]]],
  ["N-explicit-paren-non-kana",N,"｜123（ABC）",[]],
  ["N-emoji",N,"😀漢字《かんじ》",[["漢字","かんじ"]]],
  ["N-astral",N,"𠮷野《よしの》",[["𠮷野","よしの"]]],
  ["N-long-kana",N,"世界《ワールド》",[["世界","ワールド"]]],
  ["N-ordinary-paren",N,"（注：漢字《かんじ》）",[["漢字","かんじ"]]],
  ["A-explicit",A,"武州｜青梅《おうめ》の宿",[["青梅","おうめ"]]],
  ["A-implicit",A,"耳まで火照《ほて》って",[["火照","ほて"]]],
  ["A-half-bar",A,"|漢字《かんじ》",[["漢字","かんじ"]]],
  ["A-latin",A," Fanatiker《ファナチイケル》 ",[["Fanatiker","ファナチイケル"]]],
  ["A-hiragana",A,"ひらがな《ヒラガナ》",[["ひらがな","ヒラガナ"]]],
  ["A-katakana",A,"カタカナ《かたかな》",[["カタカナ","かたかな"]]],
  ["A-mixed",A,"霧の｜ロンドン警視庁《スコットランドヤード》",[["ロンドン警視庁","スコットランドヤード"]]],
  ["A-script-boundary",A,"かなカナ《かたかな》",[["カナ","かたかな"]]],
  ["A-special-han",A,"〆切《しめきり》、市ヶ谷《いちがや》、転々《てんてん》、仝《おなじ》、〇《ぜろ》",[["〆切","しめきり"],["市ヶ谷","いちがや"],["転々","てんてん"],["仝","おなじ"],["〇","ぜろ"]]],
  ["A-reading-latin",A,"漢字《Latin》",[["漢字","Latin"]]],
  ["A-long",A,"漢".repeat(11)+"《"+"か".repeat(12)+"》",[["漢".repeat(11),"か".repeat(12)]]],
  ["A-no-parentheses",A,"漢字(かんじ)",[]],
  ["A-opaque-annotation",A,"［＃「漢字《かんじ》」は太字］学校《がっこう》",[["学校","がっこう"]]],
  ["A-multiple",A,"一応《いちおう》何時《いつ》もの",[["一応","いちおう"],["何時","いつ"]]],
  ["A-astral",A,"😀𠮷野《よしの》",[["𠮷野","よしの"]]],
  ["N-newline",N,"｜漢字\n一《いち》",[["一","いち"]]],
  ["N-unclosed",N,"｜漢字《かんじ",[]],
  ["N-nested",N,"漢字《か《ん》じ》",[]],
  ["N-empty",N,"漢字《》",[]],
  ["A-empty",A,"",[]],
  ["N-malformed-surrogate",N,"\ud83d漢字《かんじ》",[["漢字","かんじ"]]],
  ["N-recovery",N,"漢字《未完\n学校《がっこう》",[["学校","がっこう"]]]
];
for (const [id,parser,source,expected] of cases) test(id,()=>check(parser,source,expected));

test("A-half-bar is literal",()=>{
  const result=A("|漢字《かんじ》");
  assert.equal(result.segments[0].raw,"|");
});
test("N-source offsets are UTF-16",()=>{
  const result=N("😀｜𠮷野《よしの》");
  const ruby=result.segments[1];
  assert.deepEqual(ruby.span,{start:2,end:11});
  assert.deepEqual(ruby.baseSpan,{start:3,end:6});
});
test("N-invalid symbols preserved and diagnosed",()=>{
  const result=check(N,"｜A&B《えー》",[]);
  assert.equal(result.diagnostics[0].code,"unverified-symbol");
});
test("deterministic malformed-input roundtrip",()=>{
  const alphabet=["漢","あ","カ","A","😀","𠮷","｜","|","《","》","(",")","（","）","\n","［","＃","］","\ud800"];
  let seed=123456789;
  for(let i=0;i<1500;i++){
    let s="";
    for(let j=0;j<45;j++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      s+=alphabet[seed%alphabet.length];
    }
    for(const parser of [N,A]){
      const r=parser(s);
      assert.equal(restoreOriginal(r),s);
      let at=0;
      for(const seg of r.segments){
        assert.equal(seg.span.start,at);
        assert.equal(s.slice(seg.span.start,seg.span.end),seg.raw);
        at=seg.span.end;
      }
      assert.equal(at,s.length);
    }
  }
});
test("invalid input",()=>assert.throws(()=>N(null),TypeError));
