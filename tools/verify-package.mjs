import assert from "node:assert/strict";
import {mkdtemp,readFile,writeFile,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {buildClassic} from "./build-classic.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const temp=await mkdtemp(join(tmpdir(),"rubyflam-pack-"));
const npm=process.platform==="win32"?"npm.cmd":"npm";
try{
  const license=await readFile(join(root,"LICENSE"),"utf8");
  const pkg=JSON.parse(await readFile(join(root,"package.json"),"utf8"));
  const lock=JSON.parse(await readFile(join(root,"package-lock.json"),"utf8"));
  assert.equal(pkg.license,"MIT");
  assert.equal(lock.packages[""].license,"MIT");
  assert.equal(pkg.private,true,"publishing must remain disabled");
  assert.equal(Object.keys(pkg.dependencies??{}).length,0);
  const classic=await buildClassic();
  assert.ok(classic.startsWith("/*!\n"+license.trimEnd()+"\n*/\n"));
  const pack=JSON.parse(execFileSync(npm,["pack","--ignore-scripts","--json","--pack-destination",temp],{cwd:root,encoding:"utf8",shell:process.platform==="win32"}))[0];
  const paths=pack.files.map(f=>f.path);
  for(const path of ["LICENSE","README.md","package.json","index.d.ts","src/index.js","src/output.js","docs/COMPATIBILITY.md","docs/SPECIFICATION.md"]) assert.ok(paths.includes(path),path);
  assert.ok(paths.every(path=>! /^(?:node_modules|tools|test|\.github|dist)\//.test(path)),paths.join(","));
  const dest=join(temp,"node_modules","rubyflam");
  await mkdir(dest,{recursive:true});
  execFileSync("tar",["-xzf",join(temp,pack.filename),"--strip-components=1","-C",dest]);
  assert.equal(await readFile(join(dest,"LICENSE"),"utf8"),license);
  await writeFile(join(temp,"consumer.mjs"),'import assert from "node:assert/strict"; import {parseNarou,restoreOriginal,convertNotation,renderHtml} from "rubyflam"; const p=parseNarou("｜漢字《かんじ》"); assert.equal(restoreOriginal(p),"｜漢字《かんじ》"); assert.equal(convertNotation(p,"aozora").ok,true); assert.ok(renderHtml(p).html.includes("<rt>かんじ</rt>"));');
  execFileSync(process.execPath,[join(temp,"consumer.mjs")],{stdio:"inherit"});
  console.log("MIT banner and local tarball consumer PASS:",pack.size,"bytes,",paths.length,"files");
}finally{await rm(temp,{recursive:true,force:true});}
