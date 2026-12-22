# 彩砂物语

Cocos Creator 3.8.x 竖屏沙画原型。用 Creator Dashboard 导入此目录，打开 assets/scenes/Main.scene，点击浏览器预览，再点「开始游戏」。支持点击相邻方块或短距离滑动。

HTML 原型保存在根目录。迁移保留横竖匹配、列重力、混色、暂存、提示、撤销和沙画逐步着色。计分遵循本项目的同色砂量守恒规则。

## 测试

安装 Node.js 和 TypeScript 后执行 npm install，再执行 npm test。npm run check 需要 Creator 导入后生成引擎声明。

## 微信

在 Creator 构建面板中选择微信小游戏，指定 Main 为启动场景，方向选竖屏。需要在微信开发者工具中导入构建目录并使用自己的 AppID。当前没有执行该构建。
