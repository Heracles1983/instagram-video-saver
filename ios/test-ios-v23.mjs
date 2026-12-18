import fs from 'node:fs';import assert from 'node:assert/strict';import vm from 'node:vm';
const source=fs.readFileSync(new URL('./HERACLES-INS-V2.3.js',import.meta.url),'utf8');
class ScriptableRequest{constructor(url){this.url=url;}async loadString(){const res=await fetch(this.url,{headers:this.headers,redirect:'manual',signal:AbortSignal.timeout(20000)});this.response={statusCode:res.status,headers:Object.fromEntries(res.headers)};return res.text();}async load(){const res=await fetch(this.url,{headers:this.headers,redirect:'manual',signal:AbortSignal.timeout(90000)});this.response={statusCode:res.status,headers:Object.fromEntries(res.headers)};const buf=Buffer.from(await res.arrayBuffer());return {toBase64String:()=>buf.toString('base64')};}}
const module={exports:{}};const context={module,Request:ScriptableRequest,Timer:{schedule:(ms,_,fn)=>setTimeout(fn,ms)},console};
await new vm.Script('(async()=>{'+source+'\n})()').runInNewContext(context);
const {parseLinks,extract,allowedMedia,encode64,decode64,zipFiles,groups,mp4,request,retry,inspectMP4,runQueue,albumPayload}=module.exports;
const p=parseLinks('https://www.instagram.com/reel/ABC123/?bqrl=x\nhttps://instagram.com/p/ABC123/\nhttps://www.instagram.com/reel/DEF456/');assert.equal(p.items.length,2);assert.equal(p.duplicate,1);
assert.equal(allowedMedia('https://foo.cdninstagram.com.evil.test/x'),false);assert.equal(allowedMedia('https://foo.cdninstagram.com/x'),true);
for(let n=0;n<128;n++){const x=Buffer.from(Array.from({length:n},(_,i)=>i*29%256));assert.equal(encode64(x),x.toString('base64'));assert.deepEqual(Buffer.from(decode64(x.toString('base64'))),x);}
const fixture=(priv=false)=>'<link rel="canonical" href="https://www.instagram.com/p/ABC123/">"init",[],['+JSON.stringify({contextJSON:JSON.stringify({code:'ABC123',user:{username:'owner',is_private:priv},video_url:'https://foo.cdninstagram.com/video.mp4'})})+']],junk';assert.equal(extract(fixture(),'ABC123').videos.length,1);assert.throws(()=>extract(fixture(true),'ABC123'));assert.throws(()=>extract('<link rel="canonical" href="https://www.instagram.com/accounts/login/">','ABC123'));
let tries=0;await assert.rejects(retry(async()=>{tries++;throw {status:403};}));assert.equal(tries,1);
const bytes=Buffer.from([0,0,0,16,102,116,121,112,105,115,111,109]);assert(mp4(bytes));const out=zipFiles([{name:'example.mp4',size:bytes.length}],()=>bytes);fs.writeFileSync('/tmp/heracles-ios-test.zip',out);console.log('PASS: canonical dedup, CDN allowlist, base64, private and login checks, restricted retry, MP4, ZIP.');
if(process.argv.includes('--live')){const code=process.argv[process.argv.indexOf('--live')+1];assert(/^[A-Za-z0-9_-]{3,32}$/.test(code),'Provide authorized shortcode after --live');const result=extract(await request('https://www.instagram.com/p/'+code+'/embed/captioned/'),code);const data=await request(result.videos[0].url,true);const b=decode64(data.toBase64String());assert(mp4(b));const f={name:code+'.mp4',size:b.length};fs.writeFileSync('/tmp/heracles-ios-live.zip',zipFiles([f],()=>b));console.log('LIVE PASS',code,b.length,'bytes');}
assert.equal(inspectMP4({toBase64String:()=>bytes.toString('base64')}),bytes.length);
assert.throws(()=>inspectMP4({toBase64String:()=>Buffer.from('not an mp4 file!!').toString('base64')}));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let active=0,peak=0,done=0;
const task=async(_x,_i,guard)=>{await guard(async()=>{active++;peak=Math.max(peak,active);await sleep(60);active--;done++;});};
let start=Date.now();await runQueue([1,2,3,4,5,6],1,task);const serial=Date.now()-start;assert.equal(peak,1);peak=0;done=0;start=Date.now();await runQueue([1,2,3,4,5,6],2,task);const parallel=Date.now()-start;assert.equal(peak,2);assert.equal(done,6);
const started=[];const stopped=await runQueue([1,2,3,4],2,async(x,i,guard)=>{started.push(x);await guard(async()=>{await sleep(x===1?5:30);if(x===1)throw {status:429};});if(x===2)await assert.rejects(guard(async()=>{throw Error('should not start')}),e=>e.status===499);});assert.equal(stopped.stopped,true);assert.deepEqual(started,[1,2]);
console.log('PASS: bounded queue and immediate 429 stop; simulated serial '+serial+'ms vs parallel '+parallel+'ms.');
assert.equal(albumPayload('batch',[{name:'test.mp4'},{name:'test2.mp4'}]),'batch/test.mp4\nbatch/test2.mp4');
assert.equal(albumPayload('batch',[]),'');
const outputs=[],writes=new Map();
class MockAlert{addTextField(){}addAction(){}addCancelAction(){}async presentAlert(){return 0;}textFieldValue(i){return i===0?'https://www.instagram.com/reel/ABC123/':'';}}
class MockRequest{constructor(url){this.url=url;}async loadString(){this.response={statusCode:200,headers:{}};return fixture();}async load(){this.response={statusCode:200,headers:{'content-type':'video/mp4'}};return {toBase64String:()=>bytes.toString('base64')};}}
const fm={documentsDirectory:()=>'/mock/iCloud/Scriptable',joinPath:(a,b)=>a+'/'+b,createDirectory(){},write:(p,d)=>writes.set(p,d),writeString:(p,d)=>writes.set(p,d)};
await new vm.Script('(async()=>{'+source+'\n})()').runInNewContext({console,args:{shortcutParameter:'ALBUM'},Pasteboard:{pasteString:()=>''},Script:{setShortcutOutput:x=>outputs.push(x),complete(){}},Alert:MockAlert,Request:MockRequest,FileManager:{iCloud:()=>fm,local:()=>{throw Error('should not use local');}}});
assert.equal(outputs[0],'');assert.match(outputs.at(-1),/^HERACLES-INS-[^/]+\/owner_ABC123_1\.mp4$/);
assert(writes.has('/mock/iCloud/Scriptable/'+outputs.at(-1)));assert.equal([...writes.keys()].filter(p=>p.endsWith('.zip')).length,0);
console.log('PASS: album mode mock downloaded MP4, iCloud staging, relative path handoff, no ZIP.');
