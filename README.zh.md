# 安静右键菜单

[English](README.md)

避免在 DeepSeek Harness 的按钮、空白区域或未划选的正文上右键时误弹只有 `Copy` 一项的系统原生菜单，
同时保留手动划选文字后的原生 `Copy`、输入框编辑菜单、`.xterm` 终端以及 DSH 内置和插件上下文菜单。

## 行为说明

- 通过零优先级 `:where(...)` 为按钮、折叠标题、标签页、菜单项、选项与开关收敛 `user-select: none`，
  不影响显式声明 `user-select: text` 的正文与代码区域。
- 在右键按下时的捕获阶段先记录真实选区几何，避免 macOS Chromium 的右键自动选词或页面别处残留选区触发原生 `Copy`。
- 拦截误触右键后顺手清除自动刷蓝的单词（或恢复页面别处原有的手动选区），不干扰已展开的 DSH 右键菜单外部关闭。
- 停用插件后立即卸载注入的样式与监听器，恢复原生行为。

## 安装

可独立安装 `@miorin/dsh-quiet-context-menu` 或通过 **模块模块化改良计划**（`@miorin/dsh-atlas-atlas`）按需启用；
也可检出本目录并执行 `pnpm install && npm test`，再在 DeepSeek Harness 的 **插件** → **添加插件** 中链接本目录。
维护与验证说明见[文档索引](docs/README.md)。
