(()=>{
 const get=id=>document.getElementById(id);
 const assert=(v,m)=>{if(!v)throw new Error(m)};
 const input=(id,value,event="input")=>{get(id).value=value;get(id).dispatchEvent(new Event(event,{bubbles:true}))};
 const report=document.createElement("pre");report.id="playground-result";document.body.append(report);
 try{
  assert(get("preview").querySelector("rt")?.textContent==="かんじ","初期表示");
  input("source","｜山田《やまだ》");
  assert(get("preview").querySelector("rt")?.textContent==="やまだ","入力反映");
  assert(get("offset").value==="-2","初期距離");
  const rt=()=>get("preview").querySelector("rt");
  function measure(writing){
   const base=document.createRange(),reading=document.createRange();
   base.selectNode(rt().parentElement.firstChild);
   reading.selectNodeContents(rt().firstElementChild??rt());
   const b=base.getBoundingClientRect(),r=reading.getBoundingClientRect();
   return {base:b.toJSON(),distance:writing==="horizontal"?b.top-r.top:r.left-b.left};
  }
  for(const writing of ["horizontal","vertical"]){
   input("writing",writing,"change");
   input("offset","0");const normal=measure(writing);
   for(const offset of [-10,10,-3.5,5]){
    input("offset",String(offset));const moved=measure(writing);
    assert(Math.abs(moved.distance-normal.distance-offset)<0.1,"距離補正の反映 "+writing+" "+offset);
    assert(JSON.stringify(moved.base)===JSON.stringify(normal.base),"親文字位置不変 "+writing);
   }
  }
  input("writing","horizontal","change");
  assert(get("source").value==="｜山田《やまだ》","距離調整で入力が変わらない");
  assert(get("aozora").value==="｜山田《やまだ》","変換");
  assert(get("original").textContent==="｜山田《やまだ》","原文");
  input("source","[[rb:漢字 > English]]｜"+"漢".repeat(80)+"《"+"あ".repeat(100)+"》");
  assert(get("preview").querySelectorAll("rt").length===1,"既定上限");
  input("maxbase","0");input("maxreading","0");
  assert(get("preview").querySelectorAll("rt").length===2,"汎用混在・無制限");
  input("maxbase","");input("maxreading","");
  input("mode","kakuyomu","change");input("source","漢字《English》・ABC《えー》・漢字（かんじ）");
  assert(get("preview").querySelectorAll("rt").length===1,"カクヨムプリセット");
  input("mode","generic","change");
  input("source","漢字｜《よみ》");
  assert(get("preview").textContent==="漢字《よみ》","抑制表示");
  input("markerconfig",JSON.stringify({additionalMarkers:[{open:"[",close:"]"}],additionalBaseMarkers:["@@"]}));
  input("source","@@かな[英語]・字《じ》");
  assert([...get("preview").querySelectorAll("rt")].map(x=>x.textContent).join(",")==="英語,じ","区切り追加");
  input("rubysize","75");
  assert(Math.abs(parseFloat(getComputedStyle(rt()).fontSize)-18)<0.1,"ルビ文字サイズ");
  input("rubysize","50");
  input("markerconfig",JSON.stringify({markers:[{open:"{",close:"}"}],baseMarkers:["@"]}));
  input("source","@かな{英語}・字《じ》");
  assert(get("preview").querySelectorAll("rt").length===1&&rt().textContent==="英語","記号置換");
  input("markerconfig","");
  input("mode","aozora","change");get("example").click();
  assert(get("preview").querySelectorAll("rt").length===3,"左右ルビ・注記");
  assert(get("narou-status").textContent.startsWith("変換不可"),"非互換表示");
  input("writing","vertical","change");
  assert(getComputedStyle(get("preview")).writingMode==="vertical-rl","縦書き");
  input("source","<img src=x onerror=alert(1)>｜漢字《<b>》");
  assert(!get("preview").querySelector("img,b,script"),"HTML安全性");
  input("mode","legacy","change");input("open","(");input("close",")");input("source","漢字(かんじ)");
  assert(get("preview").querySelector("rt")?.textContent==="かんじ","任意区切り");
  get("clear").click();assert(get("source").value===""&&get("preview").textContent==="","空入力");
  assert(document.documentElement.scrollWidth<=window.innerWidth+1,"横overflow");
  document.body.dataset.playgroundResult="PASS";report.textContent="PASS: 入力・形式・変換・縦書き・安全性・空入力・表示幅";
 }catch(e){document.body.dataset.playgroundResult="FAIL";report.textContent=String(e)}
})();
