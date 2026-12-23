# AGENTS.local

Project rules for this DSH plugin bundle.
This file supplements [AGENTS.md](AGENTS.md) and takes precedence where the two conflict.
Inside `default-workspace`, shared plugin development, UI, Atlas, and release rules live
in the workspace root's `AGENTS.local.md` and `.agents/skills/`; keep only rules specific to this bundle here.

## Scope

This bundle stops a right click on empty space from popping up the native `Copy` menu.
[src/client/index.ts](src/client/index.ts) holds the zero-specificity `user-select: none` styles for controls
and the `pointerdown` (capture on `document`) and `contextmenu` (bubble on `window`) handlers.

## Documentation and locales

- Keep `README.md` (English) and `README.zh.md` (Chinese) for users; read [DESIGN.md](DESIGN.md)
  before changing product behavior, and index implementation notes and verification records
  in [docs/README.md](docs/README.md).
- Maintain all eight locales (`en`, `zh`, `ja`, `de`, `es`, `fr`, `pt`, `ru`) together across `locale/*.json`.
  The plugin adds no runtime text, so `locale/*.json` holds only Plugin Manager metadata.
- Keep the plugin page to a short `meta.description` plus one image and a guide link in `docs/DETAIL.md` (English)
  and `docs/DETAIL.zh.md` (Chinese); other locales fall back to English.
- Write design and development documents in Chinese.

## Structure and boundaries

- Keep this bundle independently installable and toggleable,
  using supported DSH plugin APIs only (do not modify DSH or patch its internals).
  Keep the factory side-effect-free and release resources in `apply` via `ctx.effect` or `ctx.on`.
- Source lives under `src/` (`host/`, `client/`); `index.js`, `client.js`,
  and compiled `scripts/*.mjs` are build outputs ignored by Git.
- Do not declare `dsh.client.inject`, and do not depend on React, slots, or private host symbols.
  The [Host half](src/host/index.ts) is an empty module that the [bundle patch](cordis.patch.yml) loads.
- Keep the `contextmenu` listener on `window`, after `document`: `@deepseek-ai/dsh-client-ui-context-menu` closes
  on an outside right click from `document`, and must run before the native `Copy` fallback is blocked.

## Build, check, and format

- Run `pnpm install --frozen-lockfile` on checkout.
  Run `npm test`, `npm run check`, and `npm pack --dry-run --json` to verify.
- From the workspace root, also run `node tools/dsh-plugin-ts/check-inject.mts --strict plugins/dsh-quiet-context-menu`.
- In the UI, confirm that right-clicking empty space no longer opens `Copy`, that selected text can still be copied,
  and that input fields and DSH menus still work.
- Format edited Markdown with `docs/scripts/reflow md <path>`, and run `prek install` once
  after cloning, because Git does not copy hooks (in the DSH sandbox,
  commit with `PREK_HOME="${TMPDIR:?}/prek-dsh" git commit -m "..."`).
