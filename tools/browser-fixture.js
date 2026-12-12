import {parseNarou,parseAozora,restoreOriginal,convertNotation,renderHtml} from "/src/index.js";
const target=document.getElementById("target");
const report=[];
const assert=(ok,message)=>{if(!ok)throw new Error(message);};
const run=(name,fn)=>{try{report.push({name,ok:true,observation:fn()});}
catch(error){report.push({name,ok:false,error:String(error)});}};
run("actual browser ESM entry, parse and conversion",()=>{
 const source="😀｜𠮷野《よしの》";
 const p=parseNarou(source);
 assert(restoreOriginal(p)===source,"source loss");
 assert(p.segments[1].base==="𠮷野","wrong base");
 assert(convertNotation(p,"aozora").ok,"conversion failed");
 return {userAgent:navigator.userAgent};
});
run("synchronous classic script matches ESM",()=>{
 const classic=globalThis.Rubyflam;
 assert(typeof classic?.parseRenderableRubySegments==="function","classic entry unavailable");
 const source="😀漢字《かんじ》";
 assert(JSON.stringify(classic.parseNarou(source))===JSON.stringify(parseNarou(source)),"classic/ESM mismatch");
 const legacy=classic.parseRenderableRubySegments("かな交じり《かなまじり》",undefined,{allowLooseNarouImplicitBase:true});
 assert(legacy[0]?.base==="かな交じり","legacy classic mismatch");
 return {};
});
const both="青空文庫《あおぞらぶんこ》［＃「青空文庫」の左に「aozora」のルビ］";
function geometry(mode){
 target.style.writingMode=mode;
 target.innerHTML=renderHtml(parseAozora(both)).html;
 const outer=target.querySelector("ruby");
 const inner=outer?.querySelector("ruby");
 assert(outer&&inner,"two ruby elements not preserved");
 const right=inner.querySelector(":scope > rt");
 const left=outer.querySelector(":scope > rt");
 assert(right&&left,"two direct readings not preserved");
 const rightPosition=getComputedStyle(inner).rubyPosition;
 const leftPosition=getComputedStyle(outer).rubyPosition;
 assert(rightPosition==="over"&&leftPosition==="under","computed positions "+rightPosition+"/"+leftPosition);
 const a=right.getBoundingClientRect(),b=left.getBoundingClientRect();
 assert(a.width>0&&b.width>0&&a.height>0&&b.height>0,"readings have no layout");
 const pos=mode==="horizontal-tb"?a.top<b.top:a.left>b.left;
 assert(pos,"readings not on opposite sides: "+JSON.stringify({right:a.toJSON(),left:b.toJSON()}));
 const clone=target.cloneNode(true);
 for(const n of clone.querySelectorAll("rt,rp"))n.remove();
 assert(clone.textContent==="青空文庫","parent duplicated or lost");
 return {mode,rightPosition,leftPosition,right:a.toJSON(),left:b.toJSON()};
}
run("horizontal opposite-side geometry",()=>geometry("horizontal-tb"));
run("vertical-rl opposite-side geometry",()=>geometry("vertical-rl"));
run("signed offset geometry, same px on both sides and writing modes",()=>{
 const p=parseAozora(both);
 const observations=[];
 for(const mode of ["horizontal-tb","vertical-rl"]){
  target.style.writingMode=mode;
  function measure(offset){
   target.innerHTML=renderHtml(p,{rubyOffsetPx:offset}).html;
   const inner=target.querySelector("ruby ruby"),outer=inner.parentElement;
   const range=document.createRange();range.selectNode(inner.firstChild);
   const base=range.getBoundingClientRect();
   // Measure actual reading text, not the native rt layout box.
   function readingRect(rt){
    const range=document.createRange();
    range.selectNodeContents(rt.firstElementChild??rt);
    return range.getBoundingClientRect();
   }
   const a=readingRect(inner.querySelector(":scope > rt"));
   const b=readingRect(outer.querySelector(":scope > rt"));
   return {base:base.toJSON(),right:mode==="horizontal-tb"?base.top-a.top:a.left-base.left,
    left:mode==="horizontal-tb"?b.top-base.top:base.left-b.left};
  }
  const normal=measure(0);
  for(const offset of [-3.5,5]){
   const moved=measure(offset);
   assert(Math.abs(moved.right-normal.right-offset)<0.1,"normal side displacement "+mode);
   assert(Math.abs(moved.left-normal.left-offset)<0.1,"opposite side displacement "+mode);
   assert(JSON.stringify(moved.base)===JSON.stringify(normal.base),"base moved "+mode);
   observations.push({mode,offset,right:moved.right-normal.right,left:moved.left-normal.left});
  }
 }
 return observations;
});
run("HTML input stays escaped in the actual DOM",()=>{
 target.style.writingMode="horizontal-tb";
 target.innerHTML=renderHtml(parseAozora("<img src=x onerror=bad()>｜<b>&《<img src=x onerror=bad()>》")).html;
 assert(!target.querySelector("img,b,script"),"injected element");
 assert(target.querySelector("rt").textContent==="<img src=x onerror=bad()>","reading changed");
 return {text:target.textContent};
});
run("note and gaiji diagnostic",()=>{
 const p=parseAozora("誤字［＃「字」に「ママ」の注記］");
 target.innerHTML=renderHtml(p).html;
 assert(target.querySelector('ruby[data-rubyflam-kind="note"]')?.querySelector("rt")?.textContent==="ママ","missing note");
 const q=renderHtml(parseAozora("益※［＃二の字点、面区点番号1-2-22］《ますます》"));
 assert(q.diagnostics.some(x=>x.code==="render-unresolved-aozora-markup"),"missing unresolved diagnostic");
 return {};
});
document.getElementById("result").textContent=JSON.stringify(report);
document.body.dataset.result=report.every(x=>x.ok)?"PASS":"FAIL";
