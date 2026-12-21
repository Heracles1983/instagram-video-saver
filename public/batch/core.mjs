export const MAX_LINKS = 30;
export const MAX_ZIP = 100 * 1024 * 1024;
const hosts = new Set(["instagram.com","www.instagram.com","m.instagram.com","instagr.am","www.instagr.am"]);
const douyinHosts = new Set(["douyin.com","www.douyin.com","v.douyin.com","m.douyin.com"]);
export function parseLinks(text) {
  const matches = text.match(/https?:\/\/[^\s<>"'，。；]+|(?<![\w.@/])(?:www\.|m\.|v\.)?(?:instagram\.com|instagr\.am|douyin\.com)\/[^\s<>"'，。；]+/gi) || [];
  const items = new Map();
  let duplicate = 0, invalid = 0;
  for (const raw of matches) {
    try {
      const clean=raw.replace(/[)\],.!;]+$/, "");
      const url = new URL(/^https?:/i.test(clean) ? clean : "https://" + clean);
      const parts = url.pathname.split("/").filter(Boolean);
      if (url.protocol !== "https:" || url.username || url.password || url.port) { invalid++; continue; }
      if (douyinHosts.has(url.hostname)) {
        const short = url.hostname === "v.douyin.com" && parts.length===1 && /^[A-Za-z0-9_-]{3,64}$/.test(parts[0]);
        const full = /^(video|share)$/.test(parts[0]||"") && ((parts[0]==="video" && parts.length===2 && /^\d{8,24}$/.test(parts[1])) || (parts[0]==="share" && parts.length===3 && parts[1]==="video" && /^\d{8,24}$/.test(parts[2])));
        if (!short && !full) {invalid++;continue;}
        const id=parts.at(-1), key="douyin:"+(short?"share:":"video:")+id;
        if(items.has(key)){duplicate++;continue;}
        items.set(key,{key,url:short?"https://v.douyin.com/"+id+"/":"https://www.douyin.com/video/"+id,platform:"douyin",kind:"douyin",status:"pending"});
        continue;
      }
      if (!hosts.has(url.hostname) || !/^(p|reel|reels|tv|share)$/.test(parts[0]) || !/^[\w-]{3,32}$/.test(parts[1] || "")) { invalid++; continue; }
      const share = parts[0] === "share";
      const key = share ? "share:" + parts.slice(1).join("/") : "post:" + parts[1];
      if (items.has(key)) { duplicate++; if (parts[0].startsWith("reel")) items.get(key).kind = "reel"; continue; }
      items.set(key,{ key, url: "https://www.instagram.com/" + parts.join("/") + "/", platform:"instagram", kind: parts[0].startsWith("reel") || (share && parts[1] === "reel") ? "reel" : share ? "unknown" : "post", status:"pending" });
    } catch { invalid++; }
  }
  return {items:[...items.values()].slice(0,MAX_LINKS),duplicate,invalid,overflow:Math.max(0,items.size-MAX_LINKS)};
}
export async function validateLocalVideo(file) {
  if (!file.size || file.size > MAX_ZIP) throw new RequestError("文件为空或超过 100 MiB",413);
  const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
  if(header.length<12 || String.fromCharCode(...header.slice(4,8))!=="ftyp") throw new RequestError("不是有效的 MP4 文件",422);
  if(!/\.mp4$/i.test(file.name||"")) throw new RequestError("请选择 MP4 文件",422);
  const hash=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
  const key=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
  return {key:"local:"+key,name:"local_"+key.slice(0,16)+".mp4",originalName:file.name,blob:new Blob([file],{type:"video/mp4"}),kind:"local",author:null};
}
export function mediaKey(code,index){return code + ":" + index}
export function safeName(code,index,author) {
  return ((author || "instagram").replace(/[^\w-]/g,"_").slice(0,48) || "instagram") + "_" + code.replace(/[^\w-]/g,"_") + "_" + (index+1) + ".mp4";
}
export class RequestError extends Error {
  constructor(message,status=0){super(message);this.status=status;}
}
export async function retry(fn, onRetry=()=>{}, wait=ms=>new Promise(r=>setTimeout(r,ms))) {
  for(let i=0;;i++){
    try {return await fn();}
    catch(e){if(i>=2 || !(e instanceof RequestError) || (e.status!==0 && ![500,502,503,504].includes(e.status))) throw e;onRetry(i+1);await wait(750*2**i);}
  }
}
export async function resolveLink(base,url,fetcher=fetch){
  let response;
  try { response=await fetcher(base+"/api/resolve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url}),signal:AbortSignal.timeout(65000)}); }
  catch { throw new RequestError("网络错误或超时"); }
  let data;
  try { data=await response.json(); } catch { throw new RequestError("解析服务未返回有效 JSON",response.status || 502); }
  if(!response.ok) throw new RequestError(data.error||"解析失败",response.status);
  if(!/^[\w-]{3,32}$/.test(data.shortcode||"")||!Array.isArray(data.videos)) throw new RequestError("解析返回格式错误",502);
  const videos=data.videos.filter(v=>Number.isInteger(v.index)&&v.index>=0&&v.index<=20);
  if(!videos.length) throw new RequestError("没有可用视频",422);
  return {...data,videos};
}
export async function fetchVideo(base,code,index,remaining=MAX_ZIP,fetcher=fetch){
  let response;
  try { response=await fetcher(base+"/api/download?code="+encodeURIComponent(code)+"&index="+index,{signal:AbortSignal.timeout(90000)}); }
  catch {throw new RequestError("下载连接失败");}
  if(!response.ok) throw new RequestError((await response.text()).slice(0,180)||"下载失败",response.status);
  if(!/^video\/mp4\b/i.test(response.headers.get("content-type")||"")) throw new RequestError("返回内容不是 MP4",422);
  if(Number(response.headers.get("content-length"))>remaining) throw new RequestError("超过本次内存上限，请分批保存",413);
  if(!response.body) throw new RequestError("下载内容为空",502);
  const reader=response.body.getReader(), chunks=[]; let size=0;
  try {
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>remaining){await reader.cancel();throw new RequestError("超过本次内存上限，请分批保存",413);}chunks.push(value);}
  } catch(e){if(e instanceof RequestError)throw e;throw new RequestError("视频传输中断");}
  finally {reader.releaseLock();}
  const blob = new Blob(chunks,{type:"video/mp4"});
  const header=new Uint8Array(await blob.slice(0,12).arrayBuffer());
  if(size<12 || String.fromCharCode(...header.slice(4,8))!=="ftyp") throw new RequestError("内容不是有效的 MP4 文件头",422);
  return blob;
}
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
function block(n){const a=new Uint8Array(n),v=new DataView(a.buffer);return {a,u16:(o,x)=>v.setUint16(o,x,true),u32:(o,x)=>v.setUint32(o,x,true)};}
export async function makeZip(files) {
  const parts=[],central=[];let offset=0, centralSize=0;
  for(const file of files){
    const name=new TextEncoder().encode(file.name), bytes=new Uint8Array(await file.blob.arrayBuffer()),crc=crc32(bytes),len=bytes.length;
    const h=block(30);h.u32(0,0x04034b50);h.u16(4,20);h.u16(6,0x800);h.u16(12,33);h.u32(14,crc);h.u32(18,len);h.u32(22,len);h.u16(26,name.length);
    const c=block(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(14,33);c.u32(16,crc);c.u32(20,len);c.u32(24,len);c.u16(28,name.length);c.u32(42,offset);
    parts.push(h.a,name,file.blob);central.push(c.a,name);offset+=30+name.length+len;centralSize+=46+name.length;
  }
  const end=block(22);end.u32(0,0x06054b50);end.u16(8,files.length);end.u16(10,files.length);end.u32(12,centralSize);end.u32(16,offset);
  return new Blob([...parts,...central,end.a],{type:"application/zip"});
}

