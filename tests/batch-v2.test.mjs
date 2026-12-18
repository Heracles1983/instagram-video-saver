import {test} from "node:test";
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {parseLinks,retry,RequestError,resolveLink,fetchVideo,makeZip,crc32} from "../public/batch/core.mjs";
const mp4=new Uint8Array([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
test("paste, canonical dedup, Reels type, reject unsupported and cap at 30",()=>{
 const r=parseLinks("https://www.instagram.com/p/ABC123/?igsh=1\n https://instagram.com/reel/ABC123/ https://www.instagram.com/stories/foo/ https://instagram.com/share/reel/XYZ999/");
 assert.equal(r.items.length,2);assert.equal(r.duplicate,1);assert.equal(r.invalid,1);assert.equal(r.items[0].kind,"reel");assert.equal(r.items[1].kind,"reel");
 assert.equal(parseLinks(Array.from({length:35},(_,i)=>"https://instagram.com/p/abc"+i+"/").join("\n")).overflow,5);
});
test("retry transient failures only, never retry permission or rate limits",async()=>{
 let n=0;assert.equal(await retry(async()=>{if(++n<3)throw new RequestError("temporary",503);return "ok";},()=>{},async()=>{}),"ok");assert.equal(n,3);
 for(const status of [401,403,422,429]){n=0;await assert.rejects(retry(async()=>{n++;throw new RequestError("denied",status);},()=>{},async()=>{}));assert.equal(n,1);}
});
test("resolve API contract and download actual bytes from simulated service",async()=>{
 const result=await resolveLink("https://worker.test","https://instagram.com/reel/ABC123/",async(url,req)=>{assert.equal(url,"https://worker.test/api/resolve");assert.equal(JSON.parse(req.body).url,"https://instagram.com/reel/ABC123/");return Response.json({shortcode:"ABC123",videos:[{index:0}]});});
 assert.equal(result.videos.length,1);
 const blob=await fetchVideo("https://worker.test","ABC123",0,1000,async(url)=>{assert.match(url,/code=ABC123&index=0/);return new Response(mp4,{headers:{"content-type":"video/mp4"}});});
 assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),mp4);
 await assert.rejects(fetchVideo("","ABC123",0,5,async()=>new Response(mp4,{headers:{"content-type":"video/mp4"}})),/内存上限/);
 await assert.rejects(fetchVideo("","ABC123",0,1000,async()=>new Response("<html>bad</html>",{headers:{"content-type":"video/mp4"}})),/有效的 MP4/);
});
test("ZIP structure and standard CRC",async()=>{
 assert.equal(crc32(new TextEncoder().encode("123456789")),0xcbf43926);
 const blob=await makeZip([{name:"a.mp4",blob:new Blob([mp4])},{name:"failed.txt",blob:new Blob(["test"])}]);
 const data=new Uint8Array(await blob.arrayBuffer());const view=new DataView(data.buffer);
 assert.equal(view.getUint32(0,true),0x04034b50);assert.equal(view.getUint32(data.length-22,true),0x06054b50);assert.equal(view.getUint16(data.length-12,true),2);
 if(process.env.ZIP_TEST_PATH)await writeFile(process.env.ZIP_TEST_PATH,data);
});
