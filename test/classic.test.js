import test from "node:test";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import * as api from "rubyflam";
import {buildClassic} from "../tools/build-classic.mjs";

const asJSON=value=>JSON.stringify(value);
test("classic artifact is deterministic and matches the ESM exports",async()=>{
  const code=await buildClassic();
  assert.equal(await buildClassic(),code);
  const context={};
  runInNewContext(code,context,{timeout:2000});
  const classic=context.Rubyflam;
  assert.deepEqual(Object.keys(classic).sort(),Object.keys(api).sort());
  for(const source of ["😀｜𠮷野《よしの》","漢字(かんじ)","青空文庫《あおぞらぶんこ》［＃「青空文庫」の左に「aozora」のルビ］"]){
    for(const name of ["parseNarou","parseAozora","parseRuby"]){
      assert.equal(asJSON(classic[name](source)),asJSON(api[name](source)));
    }
  }
  assert.equal(asJSON(classic.parseRenderableRubySegments("かな交じり《かなまじり》",undefined,{allowLooseNarouImplicitBase:true})),
    asJSON(api.parseRenderableRubySegments("かな交じり《かなまじり》",undefined,{allowLooseNarouImplicitBase:true})));
});
test("classic artifact supports synchronous CommonJS wrapper",async()=>{
  const context={module:{exports:{}}};
  runInNewContext(await buildClassic(),context,{timeout:2000});
  assert.equal(context.Rubyflam,undefined);
  assert.deepEqual(Object.keys(context.module.exports).sort(),Object.keys(api).sort());
  assert.equal(context.module.exports.restoreOriginal(context.module.exports.parseNarou("😀漢字《かんじ》")),"😀漢字《かんじ》");
});
