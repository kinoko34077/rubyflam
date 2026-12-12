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
  const distance=()=>rt().getBoundingClientRect().top-get("preview").querySelector("ruby").getBoundingClientRect().top;
  input("offset","0");const normal=distance();
  input("offset","-3.5");assert(Math.abs(distance()-normal-3.5)<0.1,"距離補正の反映");
  assert(get("source").value==="｜山田《やまだ》","距離調整で入力が変わらない");
  assert(get("aozora").value==="｜山田《やまだ》","変換");
  assert(get("original").textContent==="｜山田《やまだ》","原文");
  input("source","[[rb:漢字 > English]]｜"+"漢".repeat(80)+"《"+"あ".repeat(100)+"》");
  assert(get("preview").querySelectorAll("rt").length===2,"汎用混在・無制限");
  input("source","漢字｜《よみ》");
  assert(get("preview").textContent==="漢字《よみ》","抑制表示");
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
