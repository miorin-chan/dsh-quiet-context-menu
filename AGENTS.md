# Agent Guidelines

Bundle-specific rules for `@miorin/dsh-quiet-context-menu`, supplementing the enclosing workspace `AGENTS.md`,
`AGENTS.local.md`, `plugins/AGENTS.md`, and `.agents/skills/`.

## Scope

This bundle stops a right click on empty space from popping up the native `Copy` menu.
[src/client/index.ts](src/client/index.ts) holds the zero-specificity `user-select: none` styles for controls
and the `pointerdown` (capture on `document`) and `contextmenu` (bubble on `window`) handlers.

## Documentation and locales

- Read [DESIGN.md](DESIGN.md) before changing product behavior, and index implementation notes
  and verification records in [docs/README.md](docs/README.md).
- Maintain all eight locales (`en`, `zh`, `ja`, `de`, `es`, `fr`, `pt`, `ru`) together across `locale/*.json`.
  The plugin adds no runtime text, so `locale/*.json` holds only Plugin Manager metadata.
- Write design and development documents in Chinese.

## Structure and boundaries

- Do not declare `dsh.client.inject`, and do not depend on React, slots, or private host symbols.
  The [Host half](src/host/index.ts) is an empty module that the [bundle patch](cordis.patch.yml) loads.
- Keep the `contextmenu` listener on `window`, after `document`: `@deepseek-ai/dsh-client-ui-context-menu` closes
  on an outside right click from `document`, and must run before the native `Copy` fallback is blocked.

## Build, check, and format

- From the workspace root, also run `node tools/dsh-plugin-ts/check-inject.mts --strict plugins/dsh-quiet-context-menu`.
- In the UI, confirm that right-clicking empty space no longer opens `Copy`, that selected text can still be copied,
  and that input fields and DSH menus still work.
