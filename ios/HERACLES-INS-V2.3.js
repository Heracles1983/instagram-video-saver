// Variables used by Scriptable.
// icon-color: blue; icon-glyph: download;
// HERACLES INS DOWNLOADER V2.3 — public, authorized media only.
const MAX_LINKS=30, MAX_PART=40*1024*1024;
const codeRE=/^[A-Za-z0-9_-]{3,32}$/;
class InsError extends Error{constructor(message,status=422){super(message);this.status=status;}}
const restricted=e=>[401,403,429].includes(e.status);
function parseLinks(text){
 const items=new Map();let duplicate=0;
 const matches=String(text).matchAll(/(?:https:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/(p|reel|reels|tv)\/([A-Za-z0-9_-]{3,32})(?=\/|\?|#|[\s<>，。；]|$)/gi);
 for(const m of matches){const kind=m[1].toLowerCase(),code=m[2];if(items.has(code)){duplicate++;if(kind.startsWith('reel'))items.get(code).kind='reel';}else items.set(code,{code,kind:kind.startsWith('reel')?'reel':'post'});}
 return {items:[...items.values()].slice(0,MAX_LINKS),duplicate,overflow:Math.max(0,items.size-MAX_LINKS)};
}
const allowedMedia=url=>typeof url==='string'&&/^https:\/\/(?:[a-z0-9-]+\.)*(?:cdninstagram\.com|fbcdn\.net)\//i.test(url);
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
const str=v=>typeof v==='string'&&v?v:null;
const decodeHTML=v=>v.replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'");
function meta(html,key){for(const tag of html.match(/<meta\b[^>]*>/gi)||[]){if(tag.match(/(?:property|name)=["']([^"']+)["']/i)?.[1]?.toLowerCase()!==key)continue;const v=tag.match(/content=["']([^"']*)["']/i)?.[1];if(v)return decodeHTML(v);}return null;}
function canonical(html){for(const tag of html.match(/<link\b[^>]*>/gi)||[]){if(/rel=["'][^"']*canonical[^"']*["']/i.test(tag)){const href=tag.match(/href=["']([^"']+)["']/i)?.[1];if(href)return decodeHTML(href);}}return meta(html,'og:url');}
function extract(html,code){
 const page=canonical(html), pageCode=page?.match(/^https:\/\/(?:www\.|m\.)?instagram\.com\/(?:p|reel|reels|tv)\/([\w-]+)(?:\/|\?|$)/i)?.[1];
 if(page&&(!pageCode||pageCode!==code))throw new InsError('作品页面无法公开访问，或需要登录');
 let root=null;try{const raw=html.match(/"init",\[\],\[([\s\S]*?)\]\],/)?.[1];const x=JSON.parse(raw);root=typeof x.contextJSON==='string'?JSON.parse(x.contextJSON):x;}catch{}
 const queue=[root]; let seen=0,privateMatch=false;
 while(queue.length&&seen++<12000){
  const x=queue.shift();if(Array.isArray(x)){queue.push(...x.slice(0,500));continue;}if(!record(x))continue;
  const owner=x.owner||x.user||{};
  if(x.is_private===true||owner.is_private===true){if(x.shortcode===code||x.code===code)privateMatch=true;continue;}
  if(x.shortcode===code||x.code===code){
   const nodes=Array.isArray(x.carousel_media)?x.carousel_media:Array.isArray(x.edge_sidecar_to_children?.edges)?x.edge_sidecar_to_children.edges.map(v=>v.node):[x];
   const videos=[];nodes.forEach((n,index)=>{if(!record(n))return;const versions=(Array.isArray(n.video_versions)?n.video_versions:[]).filter(v=>record(v)&&allowedMedia(v.url)).sort((a,b)=>(b.width||0)*(b.height||0)-(a.width||0)*(a.height||0));const url=versions[0]?.url||n.video_url;if(allowedMedia(url))videos.push({index,url});});
   if(videos.length)return {author:str(owner.username)||'',videos};
  }
  for(const v of Object.values(x))if(v&&typeof v==='object')queue.push(v);
 }
 if(privateMatch)throw new InsError('私密作品不支持下载');
 const url=meta(html,'og:video:secure_url')||meta(html,'og:video');
 if(pageCode===code&&allowedMedia(url))return {author:'',videos:[{index:0,url}]};
 throw new InsError('公开嵌入页未提供视频；可能关闭嵌入、需要登录或已删除');
}
function header(response,name){const headers=response?.headers||{};return Object.entries(headers).find(([k])=>k.toLowerCase()===name.toLowerCase())?.[1]||'';}
async function request(url,media=false){
 if(media&&!allowedMedia(url))throw new InsError('不接受非 Instagram 媒体域名');
 const req=new Request(url);req.method='GET';req.timeoutInterval=media?90:20;req.headers={Accept:media?'video/mp4,video/*;q=0.9,*/*;q=0.5':'text/html'};
 req.onRedirect=()=>null; // no alternate endpoints or login redirects
 let data;let failure;try{data=media?await req.load():await req.loadString();}catch(e){failure=e;}
 const status=req.response?.statusCode||0;
 if([401,403,429].includes(status))throw new InsError('Instagram 拒绝访问或限流，已停止',status);
 if(status>=300&&status<400)throw new InsError('服务要求跳转；本工具不跟随跳转');
 if(status>=500||!status)throw new InsError('网络连接失败或服务暂时不可用',status||0);
 if(status!==200||failure)throw new InsError('请求未成功',status||0);
 if(media&&!/^video\/mp4\b/i.test(header(req.response,'content-type')))throw new InsError('返回内容不是 MP4');
 return data;
}
async function retry(fn,progress=()=>{}){for(let i=0;;i++){try{return await fn();}catch(e){if(i>=2||![0,500,502,503,504].includes(e.status))throw e;progress('暂时失败，重试 '+(i+1)+'/2');await new Promise(r=>Timer.schedule(800*2**i,false,r));}}}
const b64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';const inverse=new Int16Array(128).fill(-1);for(let i=0;i<64;i++)inverse[b64.charCodeAt(i)]=i;
function decode64(s){if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s);const n=s.length*3/4-(s.endsWith('==')?2:s.endsWith('=')?1:0),bytes=new Uint8Array(n);let p=0;for(let i=0;i<s.length;i+=4){const v=(inverse[s.charCodeAt(i)]<<18)|(inverse[s.charCodeAt(i+1)]<<12)|((inverse[s.charCodeAt(i+2)]&63)<<6)|(inverse[s.charCodeAt(i+3)]&63);bytes[p++]=v>>16;if(p<n)bytes[p++]=v>>8;if(p<n)bytes[p++]=v;}return bytes;}
function encode64(a){if(typeof a.toBase64==='function')return a.toBase64();const parts=[];let s='',i=0;for(;i+2<a.length;i+=3){const v=a[i]<<16|a[i+1]<<8|a[i+2];s+=b64[v>>>18]+b64[(v>>>12)&63]+b64[(v>>>6)&63]+b64[v&63];if(s.length>=16384){parts.push(s);s='';}}if(i<a.length){const v=a[i]<<16|(a[i+1]||0)<<8;s+=b64[v>>>18]+b64[(v>>>12)&63]+(i+1<a.length?b64[(v>>>6)&63]:'=')+'=';}parts.push(s);return parts.join('');}
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(a){let c=0xffffffff;for(let i=0;i<a.length;i++)c=table[(c^a[i])&255]^(c>>>8);return(c^0xffffffff)>>>0;}
function block(n){const a=new Uint8Array(n),v=new DataView(a.buffer);return {a,u16:(o,x)=>v.setUint16(o,x,true),u32:(o,x)=>v.setUint32(o,x,true)};}
const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
function zipFiles(files,readBytes){
 const total=files.reduce((n,f)=>n+f.size+76+2*f.name.length,22),out=new Uint8Array(total);let p=0;const central=[];
 const put=a=>{out.set(a,p);p+=a.length;};
 for(const f of files){const a=readBytes(f),name=ascii(f.name),crc=crc32(a),len=a.length,offset=p;if(len!==f.size)throw Error('文件长度发生变化');const h=block(30);h.u32(0,0x04034b50);h.u16(4,20);h.u16(12,33);h.u32(14,crc);h.u32(18,len);h.u32(22,len);h.u16(26,name.length);put(h.a);put(name);put(a);const c=block(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(14,33);c.u32(16,crc);c.u32(20,len);c.u32(24,len);c.u16(28,name.length);c.u32(42,offset);central.push(c.a,name);}
 const start=p;for(const c of central)put(c);const size=p-start,end=block(22);end.u32(0,0x06054b50);end.u16(8,files.length);end.u16(10,files.length);end.u32(12,size);end.u32(16,start);put(end.a);return out;
}
function nameFor(code,index,author){return (author.replace(/[^\w-]/g,'_').slice(0,40)||'instagram')+'_'+code+'_'+(index+1)+'.mp4';}
function mp4(bytes){return bytes.length>=12&&String.fromCharCode(...bytes.slice(4,8))==='ftyp';}
function inspectMP4(data){
 const b64=data.toBase64String();
 const size=b64.length*3/4-(b64.endsWith('==')?2:b64.endsWith('=')?1:0);
 if(size<12||!mp4(decode64(b64.slice(0,16))))throw new InsError('无效 MP4 文件头');
 return size;
}
async function runQueue(items,limit,work){
 const state={stopped:false,started:0,finished:0};
 const guard=async fn=>{if(state.stopped)throw new InsError('队列已停止',499);try{return await fn();}catch(e){if(restricted(e))state.stopped=true;throw e;}};
 const loop=async()=>{while(!state.stopped&&state.started<items.length){const i=state.started++;try{await work(items[i],i,guard,state);}catch(e){if(restricted(e))state.stopped=true;else if(e.status!==499)throw e;}finally{state.finished++;}}};
 const results=await Promise.allSettled(Array.from({length:Math.min(limit,items.length)},()=>loop()));
 for(const r of results)if(r.status==='rejected')throw r.reason;
 return state;
}
function groups(files){const result=[];let group=[],size=0;for(const f of files){if(f.size>MAX_PART)continue;if(size+f.size>MAX_PART&&group.length){result.push(group);group=[];size=0;}group.push(f);size+=f.size;}if(group.length)result.push(group);return result;}
function albumPayload(batch,files){return files.map(f=>batch+'/'+f.name).join('\n');}
async function main(){
 const albumMode=String(args.shortcutParameter||'').trim().toUpperCase()==='ALBUM';
 if(albumMode)Script.setShortcutOutput('');

 const shared=[...(args.urls||[]),...(args.plainTexts||[])].join('\n');const clipboard=(shared||Pasteboard.pasteString()||'').replace(/\s+/g,' ');
 const a=new Alert();a.title='HERACLES INS · V2.3';a.message='仅供你拥有下载权限的公开作品。复制多条链接后运行。每批最多 30 条；请保持 Scriptable 在前台。'+(albumMode?'\n相册模式：MP4 暂存 iCloud Drive/Scriptable 并可能同步，之后由快捷指令保存到相册。':'');a.addTextField('粘贴 Instagram 作品链接',clipboard);a.addTextField('作者筛选（可留空）','');a.addAction('授权确认 · 全部作品');a.addAction('授权确认 · 仅 Reels');a.addCancelAction('取消');const choice=await a.presentAlert();if(choice<0)return;
 const parsed=parseLinks(a.textFieldValue(0)),author=a.textFieldValue(1).trim().toLowerCase(),items=parsed.items.filter(x=>choice!==1||x.kind==='reel');if(!items.length){const x=new Alert();x.title='未找到链接';x.message='请使用 instagram.com/reel/ 或 /p/ 完整链接。分享短链需先在 Instagram 打开并复制完整作品链接。';x.addAction('好');await x.presentAlert();return;}
 let selected=0;if(!albumMode){const mode=new Alert();mode.title='选择下载模式';mode.message='快速 MP4：双任务并发，不打包。快速 ZIP：双任务并发，下载后打包。稳定 ZIP：单任务，适合网络不稳定。原画质均保留。';mode.addAction('快速 MP4（推荐）');mode.addAction('快速 ZIP');mode.addAction('稳定 ZIP');mode.addCancelAction('取消');selected=await mode.presentAlert();if(selected<0)return;}const limit=selected===2?1:2,pack=!albumMode&&selected!==0;
 const batch='HERACLES-INS-'+new Date().toISOString().replace(/[:.]/g,'-');let fm,dir;try{fm=albumMode?FileManager.iCloud():FileManager.local();dir=fm.joinPath(fm.documentsDirectory(),batch);fm.createDirectory(dir,true);}catch(e){const err=new Alert();err.title='无法建立保存目录';err.message=albumMode?'请开启 iCloud Drive 和 Scriptable 的 iCloud 权限后重试。':'本地保存目录不可用，请检查存储空间。';err.addAction('好');await err.presentAlert();return;}const files=[],failed=[];let skipped=0;const startedAt=Date.now();
 const progress=m=>console.log(m);progress('链接 '+items.length+' 条，去重 '+parsed.duplicate+' 条');
 const state=await runQueue(items,limit,async({code},i,guard,state)=>{
  const tick=Date.now();progress('['+(i+1)+'/'+items.length+'] 解析 '+code);
  try{
   const result=extract(await retry(()=>guard(()=>request('https://www.instagram.com/p/'+code+'/embed/captioned/')),progress),code);
   progress(code+' 解析 '+((Date.now()-tick)/1000).toFixed(1)+'s');
   if(author&&!result.author.toLowerCase().includes(author)){skipped++;return;}
   for(const v of result.videos){
    if(state.stopped)break;
    try{const t=Date.now(),data=await retry(()=>guard(()=>request(v.url,true)),progress);
     const size=inspectMP4(data),name=nameFor(code,v.index,result.author),path=fm.joinPath(dir,name);
     fm.write(path,data);files.push({name,path,size,order:i,index:v.index});
     progress('已保存 '+name+' · '+(size/1048576).toFixed(1)+' MB · '+((Date.now()-t)/1000).toFixed(1)+'s');
    }catch(e){if(e.status===499)break;failed.push(code+' #'+(v.index+1)+'：'+e.message);if(restricted(e))throw e;}
   }
  }catch(e){if(restricted(e)){failed.push(code+'：访问限制，停止继续请求');throw e;}if(e.status!==499)failed.push(code+'：'+e.message);}
 });
 files.sort((a,b)=>a.order-b.order||a.index-b.index);
 const downloadSeconds=(Date.now()-startedAt)/1000;
 const packAt=Date.now();
 const archives=[];const groupList=pack?groups(files):[];for(let i=0;i<groupList.length;i++){try{progress('打包 '+(i+1)+'/'+groupList.length);const packed=zipFiles(groupList[i],f=>decode64(fm.read(f.path).toBase64String()));const name='HERACLES-INS-'+String(i+1).padStart(2,'0')+'.zip',path=fm.joinPath(dir,name);const data=Data.fromBase64String(encode64(packed));if(!data)throw Error('ZIP 内存不足');fm.write(path,data);archives.push(path);}catch(e){failed.push('ZIP '+(i+1)+'：'+e.message+'；原 MP4 已保留');}}
 const report=['HERACLES INS V2.3','成功 MP4：'+files.length,'重复链接：'+parsed.duplicate,'超限未导入：'+parsed.overflow,'作者筛选跳过：'+skipped,'模式：'+(albumMode?'相册交接':pack?'ZIP':'MP4')+' / '+limit+'任务','下载耗时：'+downloadSeconds.toFixed(1)+'s','打包耗时：'+((Date.now()-packAt)/1000).toFixed(1)+'s','访问限制：'+(state.stopped?'已停止；未启动 '+(items.length-state.started)+' 条':'无'),'超 40 MiB 原片（不入 ZIP）：'+(pack?files.filter(f=>f.size>MAX_PART).length:0),...failed].join('\n');fm.writeString(fm.joinPath(dir,'report.txt'),report);console.log(report);
 if(albumMode){
  // A newline-delimited list of relative paths, not URLs or a claim of import success.
  // Shortcuts must read the files from its selected Scriptable iCloud directory and save them.
  Script.setShortcutOutput(albumPayload(batch,files));
  if(!files.length){const no=new Alert();no.title='没有可保存的 MP4';no.message=report;no.addAction('好');await no.presentAlert();}
  return;
 }
 const summary=new Alert();summary.title='批量处理完成';summary.message=report+'\n\nZIP '+archives.length+' 个。文件已保存在 Scriptable 本地目录。';if(archives.length)summary.addAction('导出 ZIP');if(files.length)summary.addAction('逐个导出原始 MP4');summary.addCancelAction('完成');const action=await summary.presentAlert();if(action<0)return;if(archives.length&&action===0){for(const path of archives){try{await DocumentPicker.export(path);}catch{break;}}}else if(files.length){for(const f of files){try{await DocumentPicker.export(f.path);}catch{break;}}}
}
if(typeof Script!=='undefined'){await main();Script.complete();}
else if(typeof module!=='undefined')module.exports={parseLinks,extract,allowedMedia,encode64,decode64,zipFiles,groups,mp4,request,retry,inspectMP4,runQueue,albumPayload};
