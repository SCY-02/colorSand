# 美术规范

[三套概念对比](workshop-concepts.png) 从左到右为奶油工坊、彩砂玩具和自然手作。当前采用奶油色工坊与高对比砂雕浮饰。设计坐标为 750 × 1460，高屏额外空间按 Layout.ts 分配。光源位于左上，投影向右下。浅橡木外沿 #E9C79D，奶油内沿 #FFF1D8，凹槽 #EADAC5，环境阴影 #A77D58，亮边 #FFFAEF。以下为 UI 与粒子基色，预渲染棋子会有明暗差异。

| 砂块 | 颜色 | 砂模符号 |
|---|---|---|
| 红色 | `#FF707B` | 爱心 |
| 黄色 | `#FFDA57` | 太阳 |
| 蓝色 | `#5AB7F4` | 水滴 |
| 绿色 | `#79D59B` | 叶子 |
| 橙色 | `#FF924F` | 花朵 |
| 紫色 | `#BC92F3` | 星星 |

## 运行资源

- 棋子位于 `assets/resources/art/blocks/sand-*.png`，每张 256 × 256，图案依次为心、太阳、水滴、叶、花、星。特殊棋子由 star-tools.png 打包为五张 768 × 512 三列两行索引图，执行 ` .\tools\pack_specials.ps1` 重新生成。旧版 special_art.py 会覆盖它们。保留 .meta 与 UUID。
- `art/source/blocks/` 中 relief.png 为三列两行，tools.png 为两列两行，顺序为撤销、提示、调色、洗牌。desk.png 和 sugar.png 是工坊与橘猫原图。Windows 下在根目录执行 `.\tools\pack_workshop.ps1` 重新打包贴图及 48 × 48 动画采样。普通运行无需再打包。旧版 molded_sand.py 会覆盖新版棋子，不要混用。
- `assets/resources/art/icons/` 存放工具与砂糖，背景为 `backgrounds/workshop.png`。玻璃前层为 `bottles/crystal.png`，瓶中砂量由 JarView 动态绘制。砂糖的六个动作位于 icons/sugar-poses.png，单帧 192 × 192，依次为等待、星星眼、惊讶、紧张、张爪、合爪。通关时自动拍爪，点击跳过也会显示最终画作。
- 沙画网格 240 × 160，精细图像 480 × 320。SeasonCanvas 的浮雕模式用约 12% 的色彩提示未填区域，背景跟随实际可见填砂比例显色。每个目标区的填入独立于背景。动画和粒子不写入账本。
- `npm run trials` 重新导出离线页面。打开后选择「第 1 关 · 花田初晓」或使用 URL 片段 `#first`。该页使用同一核心和贴图，界面由 HTML 实现。
