/**
 * Browser half of `dsh-quiet-context-menu`.
 *
 * DeepSeek Harness Desktop handles `webContents.on('context-menu')` in its
 * Electron main process by popping up a single-item native `Copy` menu whenever
 * `!isEditable && selectionText.length > 0`. On macOS, Chromium/Blink
 * automatically selects the word under the cursor on right-click whenever the
 * clicked node is selectable (`user-select: auto`), and right-clicking a
 * `user-select: none` element leaves any earlier document selection intact.
 * Combined with DSH's opt-in Web context menu targets, right-clicking buttons,
 * headers, settings, plugin cards, or unselected prose routinely pops up a stray
 * native `Copy` menu.
 *
 * This module prevents those accidental popups without touching DSH core or
 * replacing native Copy on intentional selections:
 * 1. Applies zero-specificity `:where(...)` `user-select: none` to unambiguous
 *    interactive controls so buttons and tabs stop highlighting on right-click.
 * 2. Captures pre-gesture selection geometry in `document` capture `pointerdown`
 *    before Blink mutates selection for the context menu.
 * 3. Inspects unhandled `contextmenu` events in `window` bubble phase — after
 *    React root handlers and `@deepseek-ai/dsh-client-ui-context-menu`'s
 *    `document` dismissal listener — preserving built-in/plugin Web menus,
 *    editable controls, `.xterm`, and manual selections, while cancelling stray
 *    native `Copy` menus and restoring pre-click selection state.
 */

import type { Context } from '@deepseek-ai/cordis'

const PLUGIN_ID = 'dsh-quiet-context-menu'

/** Bridges inter-line leading inside multi-line manual text selections. */
const HIT_PADDING_PX = 4

/** Maximum pointer movement between secondary `pointerdown` and `contextmenu`. */
const MAX_POINTER_DRIFT_PX = 24

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

const CONTROL_SELECT_CSS = `:where(
  button,
  summary,
  [role='tab'],
  [role='menuitem'],
  [role='menuitemcheckbox'],
  [role='menuitemradio'],
  [role='option'],
  [role='switch']
) {
  -webkit-user-select: none;
  user-select: none;
}`

interface GestureSnapshot {
  readonly clientX: number
  readonly clientY: number
  readonly hadSelectionAtPoint: boolean
  readonly priorRange: Range | null
}

interface ClosestCapableElement {
  readonly tagName?: string
  readonly isContentEditable?: boolean
  readonly parentElement?: ClosestCapableElement | null
  readonly closest: (selector: string) => ClosestCapableElement | null
  readonly contains?: (node: Node | null) => boolean
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly type?: string
  readonly selectionStart?: number | null
  readonly selectionEnd?: number | null
}

function asElement(target: EventTarget | null): ClosestCapableElement | null {
  if (target === null || typeof target !== 'object') return null
  if (typeof (target as { closest?: unknown }).closest === 'function') {
    return target as unknown as ClosestCapableElement
  }
  const parent = (target as { parentElement?: unknown }).parentElement
  if (parent !== null && typeof parent === 'object' && typeof (parent as { closest?: unknown }).closest === 'function') {
    return parent as ClosestCapableElement
  }
  return null
}

function hasControlTextSelection(control: ClosestCapableElement): boolean {
  return typeof control.selectionStart === 'number'
    && typeof control.selectionEnd === 'number'
    && control.selectionStart < control.selectionEnd
}

function isSelfManagedSurface(target: EventTarget | null): boolean {
  const element = asElement(target)
  if (element === null) return false

  if (element.closest('.xterm') !== null) return true
  if (element.isContentEditable === true || element.closest('[contenteditable]:not([contenteditable="false"])') !== null) {
    return true
  }

  const control = element.closest('input, textarea')
  if (control === null) return false

  const tag = (control.tagName ?? '').toUpperCase()
  if (tag === 'TEXTAREA') {
    if (control.disabled === true) return false
    if (control.readOnly !== true) return true
    return hasControlTextSelection(control)
  }

  if (tag === 'INPUT') {
    const inputType = (control.type ?? 'text').toLowerCase()
    if (NON_TEXT_INPUT_TYPES.has(inputType)) return false
    if (control.disabled === true) return false
    if (control.readOnly !== true) return true
    return hasControlTextSelection(control)
  }

  return false
}

function isContextPointer(event: PointerEvent): boolean {
  return event.button === 2 || (event.button === 0 && event.ctrlKey)
}

function pointInRange(range: Range, x: number, y: number): boolean {
  for (const rect of Array.from(range.getClientRects())) {
    if (rect.width <= 0 && rect.height <= 0) continue
    if (
      x >= rect.left - HIT_PADDING_PX
      && x <= rect.right + HIT_PADDING_PX
      && y >= rect.top - HIT_PADDING_PX
      && y <= rect.bottom + HIT_PADDING_PX
    ) {
      return true
    }
  }
  return false
}

function selectionIntersectsTarget(selection: Selection, target: EventTarget | null): boolean {
  if (selection.rangeCount <= 0) return false
  const element = asElement(target)
  if (element === null) return false
  const range = selection.getRangeAt(0)
  if (typeof element.contains === 'function' && element.contains(range.commonAncestorContainer)) {
    return true
  }
  if (typeof range.intersectsNode === 'function') {
    try {
      return range.intersectsNode(element as unknown as Node)
    } catch {
      return false
    }
  }
  return false
}

function sameRange(left: Range, right: Range): boolean {
  return left.startContainer === right.startContainer
    && left.startOffset === right.startOffset
    && left.endContainer === right.endContainer
    && left.endOffset === right.endOffset
}

function restoreSelection(priorRange: Range | null): void {
  const selection = document.getSelection()
  if (selection === null) return
  try {
    if (priorRange === null || priorRange.collapsed) {
      if (!selection.isCollapsed) selection.removeAllRanges()
      return
    }
    if (priorRange.startContainer.isConnected === false || priorRange.endContainer.isConnected === false) {
      if (!selection.isCollapsed) selection.removeAllRanges()
      return
    }
    const current = selection.rangeCount === 1 ? selection.getRangeAt(0) : null
    if (current !== null && sameRange(current, priorRange)) return
    selection.removeAllRanges()
    selection.addRange(priorRange)
  } catch {
    // Ignore detached-DOM selection edge cases.
  }
}

export function apply(ctx: Context): void {
  ctx.effect(() => {
    const style = document.createElement('style')
    style.dataset.plugin = PLUGIN_ID
    style.textContent = CONTROL_SELECT_CSS
    document.head.appendChild(style)

    let pendingGesture: GestureSnapshot | null = null

    const clearPending = (): void => {
      pendingGesture = null
    }

    const onPointerDown = (event: PointerEvent): void => {
      if (!isContextPointer(event)) {
        pendingGesture = null
        return
      }
      const selection = document.getSelection()
      const range = selection !== null && selection.rangeCount > 0 ? selection.getRangeAt(0) : null
      const priorRange = range !== null ? range.cloneRange() : null
      const hasNonEmptySelection = selection !== null
        && !selection.isCollapsed
        && selection.toString().trim().length > 0
      const hadSelectionAtPoint = hasNonEmptySelection
        && range !== null
        && pointInRange(range, event.clientX, event.clientY)
      pendingGesture = {
        clientX: event.clientX,
        clientY: event.clientY,
        hadSelectionAtPoint,
        priorRange,
      }
    }

    const onContextMenu = (event: MouseEvent): void => {
      const gesture = pendingGesture
      pendingGesture = null

      if (event.defaultPrevented) return
      if (isSelfManagedSurface(event.target)) return

      const keyboardTriggered = gesture === null
        && event.button === 0
        && event.clientX === 0
        && event.clientY === 0
      if (keyboardTriggered) {
        const selection = document.getSelection()
        if (
          selection !== null
          && !selection.isCollapsed
          && selection.toString().trim().length > 0
          && selectionIntersectsTarget(selection, event.target)
        ) {
          return
        }
        event.preventDefault()
        return
      }

      if (
        gesture !== null
        && gesture.hadSelectionAtPoint
        && Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) <= MAX_POINTER_DRIFT_PX
      ) {
        return
      }

      event.preventDefault()
      if (gesture !== null) {
        restoreSelection(gesture.priorRange)
      }
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointercancel', clearPending, true)
    window.addEventListener('contextmenu', onContextMenu)

    return () => {
      pendingGesture = null
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointercancel', clearPending, true)
      window.removeEventListener('contextmenu', onContextMenu)
      style.remove()
    }
  }, `${PLUGIN_ID}: guard`)
}
