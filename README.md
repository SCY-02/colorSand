# 彩砂物语 ColorSand

竖屏沙画工坊。交换砂块并凑成三连，用邻接侵染调出新颜色，再消除同色砂块，为十幅沙画逐区填砂。

## 在 Cocos Creator 3.8.8 试玩

1. 将整个目录复制或克隆到装有 Cocos Creator 3.8.8 的电脑。
2. 在 Creator Dashboard 里添加本项目的根目录。首次打开时等待资源导入完成。
3. 在资源管理器中双击 `assets/scenes/Main.scene`，选择浏览器预览并点击播放。
4. 点击「开始游戏」。用鼠标或手指拖动一格，也可以依次点击相邻两格。第一关会提示可行的开局交换。

场景已绑定 Workshop 入口，界面与交互节点由 TypeScript 创建。运行资源位于 `assets/resources`。根目录的 HTML 文件是迁移参考。

## 不安装 Creator 也可验证

```powershell
npm ci
npm run check
npm test
```

使用 Node.js 24、TypeScript 5.9.3、官方 `@cocos/creator-types` 3.8.8。测试包含棋盘、砂量账本、存档、沙画遮罩、十关随机模拟和通过替身执行的界面流程。开发者面板在预览或调试构建的「设置」中可以打开，默认关闭。

## 发布与资源

微信构建步骤见 [WECHAT_BUILD.md](docs/WECHAT_BUILD.md)。当前测试环境依照约定未启动 Creator。实际浏览器、微信预览和设备性能需在目标电脑验收。 [测试结果](docs/TEST_REPORT.md)

玩法、模块和美术替换说明见 [GAME_DESIGN.md](docs/GAME_DESIGN.md)、[ARCHITECTURE.md](docs/ARCHITECTURE.md) 和 [ART_GUIDE.md](docs/ART_GUIDE.md)。
