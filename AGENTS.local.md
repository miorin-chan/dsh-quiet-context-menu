# AGENTS.local

本文件补充 [AGENTS.md](AGENTS.md)，记录安静右键菜单（`dsh-quiet-context-menu`）的项目约定。
两者冲突时以本文件为准。

## 范围与结构

- 本 bundle 独立安装，并可由 `@miorin/dsh-atlas-atlas` / `@miorin/dsh-atlas-profile` 按需启用。
  [浏览器源码](src/client/index.ts) 维护零优先级控件 `user-select: none` 样式与 `pointerdown`
  （`document` 捕获）+ `contextmenu`（`window` 冒泡）拦截逻辑。
  [Host 源码](src/host/index.ts) 是供 [bundle patch](cordis.patch.yml) 加载的空 Host 模块。
- [构建脚本](scripts/build.mts) 生成 `client.js` 和 `index.js`。
  Git 忽略生成物，npm 打包时包含它们；DSH 类型仅以 `import type` 引入。
- 本插件不声明 `dsh.client.inject`，不依赖 React、Slot 或宿主私有符号；
  所有样式与监听器均注册在 `ctx.effect` 中并在卸载时完整移除。
- `window` 冒泡阶段监听有意排在 `document` 之后，
  以保证 `@deepseek-ai/dsh-client-ui-context-menu` 在 `document` 上注册的外部右键关闭监听先运行，
  随后再由 `window` 阻止原生 `Copy` 回落。
- `locale/*.json` 保存 Plugin Manager 展示文案，八种语言为 `en`、`zh`、`ja`、`de`、`es`、`fr`、`pt`、`ru`。
  [icon.svg](icon.svg) 是 bundle 图标。

## 复用 DSH 原生界面

默认沿用 DSH 原生样式和交互。继续使用宿主已有的菜单和控件，保留其主题、焦点和键盘操作。
只有能通过少量适配跨宿主复用的通用组件，才可以在内部保留自己的设计。
DSH 入口和设置仍遵循原生约定。验证时确认右键点击空白处不再误弹 `Copy`，选中文字后仍能复制，输入框和 DSH 的菜单仍可用。

## 文档与验证

- [DESIGN.md](DESIGN.md) 是产品设计入口，变更产品行为前先阅读；成功标准只描述目标，不标记已实现或已通过。
- [README.md](README.md) 与 [README.zh.md](README.zh.md) 面向用户，
  [docs/DETAIL.md](docs/DETAIL.md) 与 [docs/DETAIL.zh.md](docs/DETAIL.zh.md) 是插件详情页短文，
  [docs/README.md](docs/README.md) 是维护索引。
- 首次安装使用 `pnpm install`（沙箱内可使用 `pnpm install --offline`）。
  改动源码后用 `npm test` 构建并执行单元测试，用 `npm run check` 核对工具产物、测试、类型、构建产物与类型版本钉住。
- 在默认工作区根目录运行 `node tools/new-dsh-plugin/cli.mts --check plugins/dsh-quiet-context-menu` 与
  `node tools/dsh-plugin-ts/check-inject.mts --strict plugins/dsh-quiet-context-menu`。
- 用 `docs/scripts/reflow md <path>` 重排修改过的 Markdown；Git 钩子用 `prek install` 安装。
- 保持生成的 [AGENTS.md](AGENTS.md) 与工作区模板一致。
