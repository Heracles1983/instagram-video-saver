# HERACLES INS DOWNLOADER V2.0

面向本人创作、已获授权或明确允许下载的公开 Instagram 视频。保留原单链接界面，在首页进入 V2.0 批量工具。

## V2.0

- 粘贴最多 30 条 Instagram 作品链接（支持分享文字）；按作品 shortcode、视频 index 双重去重。
- 逐条解析，支持公开 Reels、视频帖子及轮播视频；只在公开嵌入页可正常访问时解析，不登录、不伪装客户端、不绕过权限限制。
- 作者关键词、原始链接类型筛选，预览及逐项勾选。Reels 筛选依据输入路径，不是自动识别帖子内容；作者字段缺失时不能匹配作者。
- 暂时性网络或服务端故障自动重试最多 2 次。401/403/429 立即停止队列，不重试访问限制；失败详情可见。
- 单个 MP4 下载和选择后 ZIP 打包，ZIP 含下载失败清单，视频不再编码。内存上限 100 MiB/批，较大视频建议使用原单链接版。
- iPhone/iPad：准备文件后再点系统分享/存储文件，或下载到“文件”；MP4 可在支持的系统菜单中存储到照片，ZIP 只能保存/解压到文件。Safari 分享→添加到主屏幕。离线仅缓存应用界面，解析/下载仍需要联网。
- 不输入账号密码、不提交浏览器 Cookie，不保存视频或链接历史；后端域名设置仅在本机存储。
- 不提供任意博主主页抓取；请先收集自己有权下载的具体作品链接。公开作品不等于可以自由下载。

## 部署（推荐现有全栈 Worker）

原项目基于 React 19、Vinext、Cloudflare Workers。批量页位于 `public/batch/index.html`，复用 `/api/resolve` 与 `/api/download` 两个服务端接口。

```bash
npm ci
npm run dev
npm run build
npm run deploy
```

Worker 部署需要该账户的授权，可能受免费额度、上游访问权限和网络限制。默认同源运行，无需填写后台地址。建议先验证公开作品能解析，再启用 Pages。

## GitHub Pages（静态前端，可选）

仓库 Settings → Pages，将 Source 设为 GitHub Actions；手动运行 “Deploy batch PWA to GitHub Pages”。该流程仅发布 `public/batch`，不会部署 Worker。页面服务设置填入自己部署的 Worker 的 HTTPS 域名（不要填路径、密钥或密码）。Worker 仅对原仓库所有者的 `https://heracles1983.github.io` Pages 来源启用跨源读取。GitHub Pages 是否能在中国大陆顺畅访问取决于网络；Worker 是否可达仍需独立测试。

## 测试

Node.js >=22.13.0 和 Linux bash/GNU timeout/flock。

```bash
node --test tests/batch-v2.test.mjs
npm test
```

第一个命令测试批量解析客户端、去重、故障重试、模拟 API 的实际字节读取、MP4 校验、ZIP/CRC。它不是对真实 Instagram 的在线解析测试。实际在线测试需提供获准下载、公开可嵌入的具体作品 URL，以及可访问的 Worker 服务。

## 项目结构

- `app/page.tsx` 原单链接工具，增加 V2.0 入口
- `public/batch/` 静态 PWA，可在 Worker 或 Pages 托管
- `app/api/resolve/` 与 `app/api/download/` 解析与下载
- `lib/instagram.ts` 公开嵌入页解析、域名校验
- `worker/index.ts` Worker 入口及限定来源 CORS

[MIT License](LICENSE) © 2026 Heracles1983。Instagram 是 Meta Platforms, Inc. 的商标，本项目与之无隶属关系。遵守平台条款与适用法律。
