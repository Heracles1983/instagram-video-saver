# HERACLES INS DOWNLOADER V2.1 · iOS 本地版

无需新建云服务或服务器账号。iPhone/iPad 安装 Scriptable 后，导入 `HERACLES-INS-V2.1.scriptable`（文件分享 → Scriptable）；若系统未显示导入选项，在 Scriptable 中新建脚本并粘贴 `HERACLES-INS-V2.1.js` 完整内容。运行前从备忘录复制多条完整作品链接；打开脚本，会自动读取剪贴板。选择有权下载的作品类型，作者筛选可选。仅公开、得到授权且未限制访问的作品；作者筛选不是版权验证。不要提供 Instagram Cookie 或密码。

每批最多 30 条作品。完整 Reel / p / tv 链接可用，短分享链接请先在 Instagram 中取得完整作品链接。本地直接请求公开嵌入页，不跟随重定向。401/403/429 停止整个队列；仅临时网络/服务器故障退避重试。每条作品处理进度显示在 Scriptable 日志。每个成功 MP4 立即保存本地；默认分卷 ZIP，目标每卷不超过 40 MiB 视频数据，比单个大 ZIP 更节省内存。超过该阈值的单片保留原 MP4，不进入 ZIP。导出时选“存储到文件”位置，ZIP 可在文件 App 中解压。下载期间保持前台和屏幕开启；Scriptable 设备内存、iOS 限制及 Instagram 网络可达性影响结果。失败清单 report.txt 与视频保留在 Scriptable 本地目录。不会把链接或视频上传给 HERACLES 服务。

## 测试

`node test-ios.mjs` 验证解析、去重、媒体域名、权限、Base64、MP4 和 ZIP。实际测试：`node --use-env-proxy test-ios.mjs --live <授权作品shortcode>`（Node 24，使用运行环境既有网络设置，不是 iOS 实机）。真实解析结果依运行环境及作品权限而变化。没有验证 iPhone/iPad 真机导入、下载或内存表现。
