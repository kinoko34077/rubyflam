import {createServer} from "node:http";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
const exec=promisify(execFile);
const allowed=new Map([
 ["/",["../tools/browser-fixture.html","text/html; charset=utf-8"]],
 ["/playground-test",["../dist/rubyflam-check.html","text/html; charset=utf-8"]],
 ["/tools/browser-fixture.js",["../tools/browser-fixture.js","text/javascript; charset=utf-8"]],
 ["/dist/rubyflam.classic.js",["../dist/rubyflam.classic.js","text/javascript; charset=utf-8"]],
 ["/src/index.js",["../src/index.js","text/javascript; charset=utf-8"]],
 ["/src/output.js",["../src/output.js","text/javascript; charset=utf-8"]]
]);
const server=createServer(async(req,res)=>{
 const item=allowed.get(req.url);
 if(req.method!=="GET"||!item){res.writeHead(404);res.end();return;}
 try{
  let body=await readFile(new URL(item[0],import.meta.url),"utf8");
  if(req.url==="/playground-test"){
   const test=await readFile(new URL("./playground-browser-check.js",import.meta.url),"utf8");
   body=body.replace("</body>",()=>"<script>"+test+"</script></body>");
  }
  res.writeHead(200,{"Content-Type":item[1]});res.end(body);
 }
 catch{res.writeHead(500);res.end();}
});
const profile=await mkdtemp(join(tmpdir(),"rubyflam-browser-"));
try{
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
 const url="http://127.0.0.1:"+server.address().port+"/";
 const chrome=process.env.CHROME_BIN||"google-chrome";
 const {stdout,stderr}=await exec(chrome,[
  "--headless","--disable-gpu","--disable-dev-shm-usage",
  "--no-first-run","--no-default-browser-check","--user-data-dir="+profile,
  "--virtual-time-budget=8000","--dump-dom",url
 ],{timeout:45000,maxBuffer:2*1024*1024});
 // Don't report PASS merely because Chrome exited: require the module's
 // explicit completion marker and preserve the actual measured observations.
 const marker=stdout.match(/<body[^>]*data-result="([^"]+)"/u)?.[1];
 const report=stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/u)?.[1]||"";
 console.log("Browser result:",marker,"\n",report);
 if(marker!=="PASS"){
  console.error(stderr.slice(-3000));
  throw new Error("Browser entry or geometry verification did not pass");
 }
 const page=await exec(chrome,[
  "--headless","--disable-gpu","--disable-dev-shm-usage",
  "--no-first-run","--no-default-browser-check","--user-data-dir="+profile,
  "--window-size=390,844","--virtual-time-budget=8000","--dump-dom",url+"playground-test"
 ],{timeout:45000,maxBuffer:2*1024*1024});
 const pageMarker=page.stdout.match(/<body[^>]*data-playground-result="([^"]+)"/u)?.[1];
 console.log("Playground result:",pageMarker);
 if(pageMarker!=="PASS")throw new Error("確認ページ検証失敗: "+page.stdout.match(/<pre id="playground-result">([\s\S]*?)<\/pre>/u)?.[1]);
}finally{
 await new Promise(resolve=>server.close(resolve));
 await rm(profile,{recursive:true,force:true});
}
