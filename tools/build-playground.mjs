import {readFile,mkdir,writeFile} from "node:fs/promises";
import {buildClassic} from "./build-classic.mjs";

const template=await readFile(new URL("./playground.html",import.meta.url),"utf8");
const marker="<!-- RUBYFLAM_CLASSIC -->";
if(template.split(marker).length!==2)throw new Error("ライブラリ同梱位置が不正");
const classic=await buildClassic();
if(/<\/script/i.test(classic))throw new Error("script終了タグを含む生成物");
const html=template.replace(marker,()=>"<script>\n"+classic+"</script>");
const dir=new URL("../dist/",import.meta.url);
await mkdir(dir,{recursive:true});
await writeFile(new URL("rubyflam-check.html",dir),html,"utf8");
console.log("Generated dist/rubyflam-check.html ("+Buffer.byteLength(html)+" bytes)");
