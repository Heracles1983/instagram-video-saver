import {parseLinks,mediaKey,safeName,retry,resolveLink,fetchVideo,makeZip,MAX_ZIP,validateLocalVideo} from "./core.mjs";
const $=id=>document.getElementById(id), el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
let queue=[], media=new Map(), selected=new Set(), busy=false, prepared=null, base="";
const pages=location.hostname.endsWith(".github.io");
if(pages){$("legacy").hidden=true;notice("Instagram 解析需要设置原 Worker；抖音链接及本地 MP4 不需要后端。");}
try{base=localStorage.getItem("heracles-ins-backend")||"";}catch{}
$("backend").value=base;
function notice(t){$("notice").textContent=t;}
function requireConsent(){if(!$("consent").checked){notice("请先确认你拥有下载权限。");return false;}return true;}
function setBusy(b){busy=b;render();}
function button(label,fn){const b=el("button",label,"secondary");b.disabled=busy;b.onclick=fn;return b;}
function filtered(){const kind=$("kind").value,a=$("author").value.trim().replace(/^@/,"").toLowerCase();return [...media.values()].filter(v=>(kind==="all"||v.kind===kind)&&(!a||(v.author||"").toLowerCase().includes(a)));}
function safeMediaURL(raw){try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&/(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(u.hostname)?u.href:null;}catch{return null;}}
function render(){
  $("total").textContent=queue.length;$("done").textContent=queue.filter(x=>x.status==="done").length;$("failed").textContent=queue.filter(x=>x.status==="failed").length;$("chosen").textContent=selected.size;
  $("resolve").disabled=busy;$("localFiles").disabled=busy;$("paste").disabled=busy;$("retry").disabled=busy||!queue.some(x=>x.status==="failed"&&!x.blocked);$("zip").disabled=busy||!selected.size;$("saveBackend").disabled=busy;
  $("queue").replaceChildren();
  if(!queue.length)$("queue").append(el("p","等待添加链接","muted"));
  for(const item of queue){const row=el("div",undefined,"qrow"),info=el("div"),label=el("strong",item.url.split("/").filter(Boolean).slice(-2).join("/"));info.append(label,el("small",item.error||item.url));if(item.platform==="douyin"){const link=el("a","打开抖音官方页面","secondary");link.href=item.url;link.target="_blank";link.rel="noopener noreferrer";info.append(link);}row.append(info,el("span",({pending:"等待",working:"解析中",done:"完成",failed:"失败",retry:"重试中",manual:"待官方保存"})[item.status]));$("queue").append(row);}
  $("results").replaceChildren();
  const visible=filtered();
  if(!visible.length)$("results").append(el("p","没有符合条件的作品","muted"));
  for(const v of visible){
    const row=el("div",undefined,"video"),check=el("input");check.type="checkbox";check.checked=selected.has(v.key);check.disabled=busy;check.setAttribute("aria-label","选择 "+v.name);
    check.onchange=()=>{check.checked?selected.add(v.key):selected.delete(v.key);$("chosen").textContent=selected.size;$("zip").disabled=busy||!selected.size;};row.append(check);
    const poster=safeMediaURL(v.thumbnailUrl);if(poster){const img=el("img");img.src=poster;img.loading="lazy";img.alt="";row.append(img);}
    const info=el("div");info.append(el("strong",v.author?"@"+v.author:(v.originalName||v.name)),el("small",(v.kind==="local"?"本地 MP4":v.kind==="reel"?"Reel":"Instagram 视频")+" · "+(v.width&&v.height?v.width+"×"+v.height:"MP4")+" · "+v.name));
    const actions=el("div",undefined,"actions");const source=safeMediaURL(v.videoUrl);
    if(source)actions.append(button("预览",()=>{const old=info.querySelector("video");if(old){old.remove();return;}const player=el("video");player.src=source;player.controls=true;player.playsInline=true;player.preload="none";info.append(player);}));
    actions.append(button("保存 MP4",()=>downloadOne(v)));info.append(actions);row.append(info);$("results").append(row);
  }
}
$("paste").onclick=async()=>{try{$("input").value+=($("input").value?"\n":"")+await navigator.clipboard.readText();}catch{notice("请长按输入框手动粘贴。");}};
$("saveBackend").onclick=()=>{try{const str=$("backend").value.trim();if(!str){base="";localStorage.removeItem("heracles-ins-backend");}else{const u=new URL(str);if(u.protocol!=="https:"||u.username||u.password||u.port||u.pathname!=="/"||u.search||u.hash)throw Error();base=u.origin;localStorage.setItem("heracles-ins-backend",base);}$("backend").value=base;notice("服务设置已应用。");}catch{notice("请输入 HTTPS 后端域名，不包含路径、账号或密码。");}};
$("kind").onchange=render;$("author").oninput=render;
$("selectAll").onclick=()=>{if(busy)return;filtered().forEach(v=>selected.add(v.key));render();};$("unselect").onclick=()=>{if(busy)return;selected.clear();render();};
$("resolve").onclick=async()=>{if(busy||!requireConsent())return;const parsed=parseLinks($("input").value);if(!parsed.items.length){notice("未找到支持的 Instagram 或抖音视频链接。");return;}queue=parsed.items;for(const [k,v] of media){if(!v.blob){media.delete(k);selected.delete(k);}}clearPrepared();notice("合并重复 "+parsed.duplicate+" 条；无效 "+parsed.invalid+" 条；超出上限 "+parsed.overflow+" 条。");await run(queue);};
$("retry").onclick=()=>{if(!busy&&requireConsent())run(queue.filter(q=>q.status==="failed"&&!q.blocked));};
async function run(items){
 setBusy(true);let stop=false;
 for(const item of items){
   if(item.platform==="douyin"){item.status="manual";item.error="网页未核验下载权限：请打开抖音，用官方分享 → 保存本地，再导入 MP4。禁止下载时请停止。";render();continue;}
   if(pages&&!base){item.status="failed";item.error="Instagram 需先配置原 Worker；配置后重试。";item.blocked=false;render();continue;}
   if(stop){item.status="failed";item.error="已停止：服务限制，请稍后再试";item.blocked=true;continue;}
   item.status="working";item.error="";render();
   try{
     const data=await retry(()=>resolveLink(base,item.url),n=>{item.status="retry";item.error="自动重试 "+n+"/2";render();});
     for(const v of data.videos){const key=mediaKey(data.shortcode,v.index);if(media.has(key)){if(item.kind==="reel")media.get(key).kind="reel";continue;}media.set(key,{...v,key,code:data.shortcode,kind:item.kind,author:typeof data.author==="string"?data.author:null,name:safeName(data.shortcode,v.index,typeof data.author==="string"?data.author:null)});selected.add(key);}
     item.status="done";item.error=data.videos.length+" 个视频";
   }catch(e){item.status="failed";item.error=e.message;item.blocked=[401,403,404,422,429].includes(e.status);if([401,403,429].includes(e.status))stop=true;}
   render();await new Promise(r=>setTimeout(r,400));
 }
 setBusy(false);notice("队列处理完成。抖音需官方保存后导入；Instagram 已解析的作品可勾选下载。");
}
function clearPrepared(){if(prepared){URL.revokeObjectURL(prepared.url);prepared=null;}$("prepared").replaceChildren();}
function showPrepared(blob,name){clearPrepared();const url=URL.createObjectURL(blob);prepared={url,name};const file=new File([blob],name,{type:blob.type});const a=el("a","下载文件");a.href=url;a.download=name;a.className="secondary";$("prepared").append(a);if(navigator.share&&navigator.canShare?.({files:[file]})){$("prepared").append(button("系统分享 / 存储文件",async()=>{try{await navigator.share({files:[file]});}catch(e){if(e.name!=="AbortError")notice("分享失败，可使用“下载文件”。");}}));}$("prepared").scrollIntoView({block:"nearest"});}
async function downloadOne(v){if(busy||!requireConsent())return;setBusy(true);clearPrepared();try{notice("正在准备 "+v.name);const blob=v.blob||await retry(()=>fetchVideo(base,v.code,v.index,MAX_ZIP),n=>notice("下载重试 "+n+"/2"));setBusy(false);showPrepared(blob,v.name);notice("视频已准备好，点击下载文件或系统分享。");}catch(e){notice(e.message+"；如果视频过大，可使用原单链接版下载。");setBusy(false);}}
$("zip").onclick=async()=>{if(busy||!selected.size||!requireConsent())return;setBusy(true);clearPrepared();const list=[...selected].map(k=>media.get(k)).filter(Boolean),files=[],failed=[];let size=0;
 for(let i=0;i<list.length;i++){const v=list[i];notice("下载 "+(i+1)+"/"+list.length+" · "+Math.round(size/1048576)+" MiB");try{const blob=v.blob||await retry(()=>fetchVideo(base,v.code,v.index,MAX_ZIP-size),n=>notice("下载 "+(i+1)+"，重试 "+n+"/2"));if(blob.size>MAX_ZIP-size)throw new Error("超过 100 MiB，请分批打包");files.push({name:v.name,blob});size+=blob.size;}catch(e){failed.push(v.name+"："+e.message);if([401,403,429].includes(e.status)){failed.push("其余作品因服务访问限制停止");break;}}}
 try{if(!files.length){notice("未生成 ZIP："+failed.join("；"));return;}if(failed.length)files.push({name:"failed.txt",blob:new Blob([failed.join("\n")],{type:"text/plain"})});const blob=await makeZip(files);setBusy(false);showPrepared(blob,"HERACLES_VIDEO_"+new Date().toISOString().slice(0,10)+".zip");notice("ZIP 已准备好："+(files.length-(failed.length?1:0))+" 个视频"+(failed.length?"，失败详情见 failed.txt":"")+"。请点击保存。");}catch(e){notice("ZIP 生成失败："+e.message);}finally{setBusy(false);}
};
$("localFiles").onchange=async()=>{
 if(busy||!requireConsent()){$("localFiles").value="";return;}
 const files=[...$("localFiles").files];$("localFiles").value="";setBusy(true);clearPrepared();
 let added=0,dup=0, errors=[];
 let size=[...media.values()].reduce((n,v)=>n+(v.blob?.size||0),0);
 try{for(const file of files){
  if(size+file.size>MAX_ZIP){errors.push(file.name+"：超过本地文件 100 MiB 上限");continue;}
  try{const v=await validateLocalVideo(file);if(media.has(v.key)){dup++;continue;}media.set(v.key,v);selected.add(v.key);size+=v.blob.size;added++;}catch(e){errors.push(file.name+"："+e.message);}
 }}finally{setBusy(false);notice("已导入 "+added+" 个 MP4，重复 "+dup+" 个。"+(errors.length?errors.join("；"):""));}
};
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
render();

