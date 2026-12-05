# 项目文档

- [产品设计](../DESIGN.md)：问题背景、目标体验、边界与可观察验收标准。
- [English README](../README.md) · [中文 README](../README.zh.md)：行为简介与安装方式。
- [英文详情短文](DETAIL.md) · [中文详情短文](DETAIL.zh.md)：Plugin Manager 详情页展示文本。
- [浏览器源码](../src/client/index.ts) · [单元测试](../test/client.test.mts)：样式收敛、事件时序与回归测试。
- [通用约定](../AGENTS.md) · [项目约定](../AGENTS.local.md)：维护规范与检查命令。

## 机制要点

- Electron 主进程的 `webContents.on('context-menu')` 在非可编辑区域只要检测到 `selectionText.length > 0`
  就会弹出单条 `Copy` 原生菜单；macOS Blink 在右键可选文本时会自动选中光标下的单词，从而触发该回落。
- 本插件在 `document` 捕获阶段记录右键前的选区矩形（`4px` 容差桥接多行行距），并在 `window` 冒泡阶段检查未
  拦截的 `contextmenu`（晚于 React 根节点与 `@deepseek-ai/dsh-client-ui-context-menu` 在 `document` 上的外部关闭监听）。
- 若右键前点击位置不在已有非空选区内，且目标不属于可编辑输入区、含选区只读输入区或 `.xterm`，
  则调用 `preventDefault()` 并恢复 `pointerdown` 前的选区状态。
