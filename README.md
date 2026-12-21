# HERACLES VIDEO DOWNLOADER V3.0

在原 Instagram 服务基础上升级为双平台视频整理与保存工具。仅用于本人创作、已获授权或平台明确允许下载的视频。

## 当前支持

- Instagram：保留 V2 的公开嵌入页解析、Reels/视频帖子/轮播视频、MP4 下载及筛选。需要原 Worker 正常访问上游。
- 抖音：识别分享文字中的 v.douyin.com 短链和官方视频长链，按链接去重、打开官方页面。**目前不能从分享链接自动下载**：浏览器测试中页面停留在“视频数据加载中”，无法核验该作品的下载权限；没有已验证的官方自动下载接口或授权凭证。请在抖音分享菜单使用允许的“保存本地”，然后导入 MP4。禁止保存的作品不要尝试绕过。
- 本地文件：多选导入已有合法 MP4、验证 MP4 文件头、SHA-256 内容去重，不上传文件。可与 Instagram 下载视频一起打包 ZIP。
- 失败重试：网络错误和 5xx 最多自动重试两次；遇到 401/403/429 停止 Instagram 请求，不重试访问限制。抖音待官方保存属于人工状态，不计为解析成功。
- 本地导入/ZIP 每批 100 MiB；较大文件分批保存。ZIP 包含失败清单（部分失败时）。
- iPhone/iPad：Safari 支持添加主屏幕；文件准备好后点击下载/系统分享，MP4 可在系统支持时保存到照片，ZIP 保存到文件。不能保证 iOS 版本都提供相册保存选项。
- 不输入平台密码、不提交 Cookie、不记录链接历史；后端域名仅保存在本机。抖音不向后端发送请求。

## 复用原部署

Worker 仍使用原 `/api/resolve` 和 `/api/download`，无需新增后端、账号或密钥。
```bash
npm ci
npm test
npm run deploy
```
最后一步需现有 Cloudflare 账户授权。GitHub Pages 原工作流 “Deploy batch PWA to GitHub Pages” 手动运行后发布 `public/batch`。Pages 中填写原可信 Worker HTTPS 域名才能解析 Instagram；抖音官方保存和本地导入无需 Worker。

## 验证

```bash
node --test tests/batch-v2.test.mjs tests/batch-v3.test.mjs
npm test
```
单元测试包含去重、链接安全校验、MP4 文件头、ZIP、模拟 Instagram API 和重试；不代表真实平台下载已成功。在线验收需要可访问的 Worker、已获下载授权的 Instagram/抖音样本和实际 iPhone/iPad。

[MIT License](LICENSE) © 2026 Heracles1983。项目与 Instagram、抖音无隶属关系。
