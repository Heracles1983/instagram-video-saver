import {test} from "node:test";
import assert from "node:assert/strict";
import {parseLinks,validateLocalVideo,makeZip,MAX_ZIP} from "../public/batch/core.mjs";
const mp4=new Uint8Array([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
test("mixed share text recognizes Douyin and Instagram, normalizes and deduplicates",()=>{
 const r=parseLinks("复制打开抖音 https://v.douyin.com/AbC12/  https://www.douyin.com/video/1234567890123456789?foo=1 https://m.douyin.com/share/video/1234567890123456789/ https://instagram.com/reel/ABC123/");
 assert.equal(r.items.length,3);assert.equal(r.duplicate,1);
 assert.deepEqual(r.items.map(i=>i.platform),["douyin","douyin","instagram"]);
 assert.equal(r.items[0].url,"https://v.douyin.com/AbC12/");
 assert.equal(r.items[1].url,"https://www.douyin.com/video/1234567890123456789");
});
test("rejects unrelated, login, non-HTTPS, deceptive host or arbitrary path",()=>{
 const r=parseLinks("https://www.douyin.com/user/12345678 https://douyin.com.evil.test/video/123456789 https://bad.test/www.douyin.com/video/123456789 http://www.douyin.com/video/123456789 https://user@v.douyin.com/ABC123/ https://v.douyin.com/ABC123/extra");
 assert.equal(r.items.length,0);
});
test("import official saved MP4 validates signature and deduplicates by content",async()=>{
 const a=await validateLocalVideo(new File([mp4],"a.mp4"));
 const b=await validateLocalVideo(new File([mp4],"b.mp4"));
 assert.equal(a.key,b.key);assert.equal(a.name,b.name);
 assert.deepEqual(new Uint8Array(await a.blob.arrayBuffer()),mp4);
 await assert.rejects(validateLocalVideo(new File(["invalid"],"a.mp4")),/有效/);
 await assert.rejects(validateLocalVideo(new File([mp4],"a.mov")),/MP4/);
 await assert.rejects(validateLocalVideo({size:MAX_ZIP+1}),/100 MiB/);
 const zip=await makeZip([a]);assert.equal(zip.type,"application/zip");
 assert.equal(new DataView(await zip.arrayBuffer()).getUint32(0,true),0x04034b50);
});
