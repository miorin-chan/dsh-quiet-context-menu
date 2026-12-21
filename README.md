# Quiet context menu

[中文](README.zh.md)

Suppresses accidental single-item native `Copy` context menus when right-clicking buttons, unselected prose,
or blank areas in DeepSeek Harness, while preserving intentional manual selection copy, editable input menus,
`.xterm` terminals, and built-in or plugin context menus.

## Behavior

- Applies zero-specificity `:where(...)` `user-select: none` to interactive controls (`button`, `summary`,
  `tab`, `menuitem`, `option`, `switch`) without overriding explicit `user-select: text`.
- Captures pre-gesture selection bounds before macOS Chromium auto-selects a word on right-click.
- Cancels unhandled non-editable `contextmenu` events outside an existing manual selection
  and restores the prior selection state so stray words are not left highlighted.
- Disabling the plugin removes the injected stylesheet and listeners immediately.

## Installation

Install `@miorin/dsh-quiet-context-menu` on its own or enable it
via **Atlas Modular Improvement Plan** (`@miorin/dsh-atlas-atlas`), or prepare this local checkout
with `pnpm install && npm test` and link the directory in DeepSeek Harness **Plugins** → **Add plugin**.
See the [maintenance index](docs/README.md) for development and verification details.
