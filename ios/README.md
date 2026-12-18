# HERACLES INS DOWNLOADER V2.1 · iOS 本地版

无需新建云服务或服务器账号。iPhone/iPad 安装 Scriptable 后，导入 `HERACLES-INS-V2.1.scriptable`（文件分享 → Scriptable）；若系统未显示导入选项，在 Scriptable 中新建脚本并粘贴 `HERACLES-INS-V2.1.js` 完整内容。运行前从备忘录复制多条完整作品链接；打开脚本，会自动读取剪贴板。选择有权下载的作品类型，作者筛选可选。仅公开、得到授权且未限制访问的作品；作者筛选不是版权验证。不要提供 Instagram Cookie 或密码。

每批最多 30 条作品。完整 Reel / p / tv 链接可用，短分享链接请先在 Instagram 中取得完整作品链接。本地直接请求公开嵌入页，不跟随重定向。401/403/429 停止整个队列；仅临时网络/服务器故障退避重试。每条作品处理进度显示在 Scriptable 日志。每个成功 MP4 立即保存本地；默认分卷 ZIP，目标每卷不超过 40 MiB 视频数据，比单个大 ZIP 更节省内存。超过该阈值的单片保留原 MP4，不进入 ZIP。导出时选“存储到文件”位置，ZIP 可在文件 App 中解压。下载期间保持前台和屏幕开启；Scriptable 设备内存、iOS 限制及 Instagram 网络可达性影响结果。失败清单 report.txt 与视频保留在 Scriptable 本地目录。不会把链接或视频上传给 HERACLES 服务。

## 测试

`node test-ios.mjs` 验证解析、去重、媒体域名、权限、Base64、MP4 和 ZIP。实际测试：`node --use-env-proxy test-ios.mjs --live <授权作品shortcode>`（Node 24，使用运行环境既有网络设置，不是 iOS 实机）。真实解析结果依运行环境及作品权限而变化。没有验证 iPhone/iPad 真机导入、下载或内存表现。

## V2.2 加速版

导入 `HERACLES-INS-V2.2.scriptable`（保留 V2.1 以便回退）。新增快速 MP4（两条作品同时处理、不生成 ZIP）、快速 ZIP（两条作品同时处理并分卷打包）和稳定 ZIP（单任务）。保留原始画质。每个 HTTP 请求发出前检查共享停止状态，收到 401/403/429 时不再启动请求，已经发出的任务可能完成；不切换代理、不重试访问限制。MP4 保存校验只解码文件头，避免重复整段 JavaScript 解码；支持原生 Base64 转换的运行时还会加速 ZIP。完成报告显示下载与打包耗时。两任务可能占用更多内存和带宽，遇到限流或大文件请选稳定模式。Node 模拟测试验证并发上限、停止机制与 ZIP；并非 iOS 真机网速保证。

## V2.3 相册模式（配套 Apple 快捷指令）

Scriptable 的 Photos.save 只支持 Image，不支持 MP4。导入 V2.3 后，在苹果快捷指令创建“HERACLES 保存到相册”：
1. 添加 Scriptable “Run Script/运行脚本”，选 HERACLES INS V2.3；Parameter/参数填文本 ALBUM，打开 Run In App/在 App 中运行（若显示）。
2. 添加“如果”：上一步运行脚本输出有任何值。
3. 在如果分支中添加“拆分文本”，输入运行脚本输出，分隔符为新行。
4. 添加“对每项重复”，输入拆分后的文本。
5. 在重复内部添加“从文件夹获取文件”（Get File from Folder），选择 iCloud Drive/Scriptable 文件夹，路径为重复项目（包含批次子目录及 MP4 文件名）。
6. 在重复内部添加“存储到相簿”，输入上一步的文件，选择“最近项目”或自选相册。结束重复、结束如果。

复制有下载权限的链接并运行快捷指令。确认授权后，两任务下载，校验 MP4，暂存于 iCloud Drive/Scriptable 批次目录，返回相对路径列表；快捷指令逐个读取并写相册，无 ZIP。首次须允许 iCloud Drive、文件夹和相册权限。暂存 MP4 可能同步到 iCloud；确认已进入相册再手动删除批次文件夹，以免重复占空间。批次内去重，跨批次相册可能重复。直接从 Scriptable 运行不传 ALBUM 时，仍保留 V2.2 的本地三模式。取消或无下载结果返回空文本。未能在 iOS 实机验证，因此不得把文件交接测试当成已经保存进相册的证明。
