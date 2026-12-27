# 工坊资源生产与验收

四季十幅画由 `tools/seasonal_art.py` 从两张原图裁出。每幅画使用 480×320 索引色纹理，240×160 个落砂格各控制四个像素。区域按位置和颜色提取，完整画与遮罩对照见 `art/previews/seasons.png`。关卡的区域顺序对应脚本中的 KEYS，变更时需同步更新并执行 `npm run art` 和 `npm test`。

执行 `npm ci` 后运行 `npm run art`（Python 需要 Pillow）。脚本使用固定随机种子，重复执行覆盖派生资源，不覆盖 AI 原图。随后执行 `npm test`。

`art/manifest.json` 记录运行资源尺寸、来源、光照和用途；`art/prompts/workshop.md` 记录提示词及透明通道验收。原图、概念、作品导出均在 art，运行目录只放已接入的木桌、木框、按钮与六色砂块。

`tools/export_artwork.cjs` 直接读取纯 TypeScript 核心的 Artwork 与 LEVELS。每关输出完整彩色图、空白轮廓、区域 ID 图、独立遮罩、颜色和面积映射、关卡 JSON 与缩略图。输出尺寸统一为 1024×768，ID 使用最近邻缩放；背景 ID 为 0，区域 ID 从 1 起。区域面积检查拒绝空区域，重叠和遗漏检查基于运行时最终分区。覆盖报告位于 `art/previews/validation.json`。这些图是编辑资产，运行沙画仍由相同核心分区动态落砂绘制，无重复大图打包。

六色砂块共享透明轮廓和 AI 颗粒纹理，保留形状符号辅助识别。Graphics 提供加载期间的界面，独立 Sprite 加载后覆盖材质。每个材质节点销毁时释放自行创建的 SpriteFrame，Texture2D 由 resources 缓存管理。

尚待正式视觉验收：Creator 浏览器预览截图、390×844 / 320×568 / 430×932 对比、微信真机截图和纹理压缩参数。概念图和测试替身不能代替这项验收。储砂瓶仍由可交互 Graphics 动态绘制，独立玻璃素材及独立道具图标待后续补齐。

2026-12-23 验证：`npm test` 26/26 通过；资源管线检查十关区域有效性通过；人工查看六色预览图，轮廓、符号与阴影保持一致。已启动本机 Creator 3.8.8 Web Mobile 构建，但编辑器报告 `Failed to connect to login server: read ECONNRESET`，未产生构建目录或游戏截图。日志位于 `temp/creator-stdout.log` 与 `temp/creator-stderr.log`，因此当前不宣称已完成真实引擎画面验收或达到商业美术终验标准。
