import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { createTestContext, loadClientBundle } from '@miorin/dsh-plugin-test-kit'

const bundle = loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-quiet-context-menu',
})

interface FakeRect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly width: number
  readonly height: number
}

interface FakeNode {
  isConnected?: boolean
}

interface FakeRange {
  readonly startContainer: FakeNode
  readonly startOffset: number
  readonly endContainer: FakeNode
  readonly endOffset: number
  readonly collapsed: boolean
  readonly commonAncestorContainer: FakeNode
  readonly text: string
  readonly rects: readonly FakeRect[]
  getClientRects: () => readonly FakeRect[]
  cloneRange: () => FakeRange
  intersectsNode: (node: FakeNode) => boolean
}

function makeRange({
  text,
  rects = [],
  collapsed = text.length === 0,
  startOffset = 0,
  endOffset = text.length,
  container = { isConnected: true },
  intersects = false,
}: {
  text: string
  rects?: readonly FakeRect[]
  collapsed?: boolean
  startOffset?: number
  endOffset?: number
  container?: FakeNode
  intersects?: boolean
}): FakeRange {
  const build = (): FakeRange => ({
    startContainer: container,
    startOffset,
    endContainer: container,
    endOffset,
    collapsed,
    commonAncestorContainer: container,
    text,
    rects,
    getClientRects: () => rects,
    cloneRange: () => build(),
    intersectsNode: () => intersects,
  })
  return build()
}

interface FakeElement extends FakeNode {
  readonly tagName: string
  readonly isContentEditable?: boolean
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly type?: string
  readonly selectionStart?: number | null
  readonly selectionEnd?: number | null
  readonly selectors?: readonly string[]
  readonly containedNodes?: readonly FakeNode[]
  readonly closest: (selector: string) => FakeElement | null
  readonly contains: (node: FakeNode | null) => boolean
}

function makeElement(options: {
  tagName?: string
  isContentEditable?: boolean
  disabled?: boolean
  readOnly?: boolean
  type?: string
  selectionStart?: number | null
  selectionEnd?: number | null
  matches?: readonly string[]
  containedNodes?: readonly FakeNode[]
} = {}): FakeElement {
  const tagName = (options.tagName ?? 'DIV').toUpperCase()
  const matches = new Set(options.matches ?? [])
  const contained = new Set(options.containedNodes ?? [])
  const element: FakeElement = {
    isConnected: true,
    tagName,
    isContentEditable: options.isContentEditable,
    disabled: options.disabled,
    readOnly: options.readOnly,
    type: options.type,
    selectionStart: options.selectionStart,
    selectionEnd: options.selectionEnd,
    closest(selector: string) {
      for (const token of selector.split(',').map(part => part.trim())) {
        if (matches.has(token)) return element
        if (token === 'input' && tagName === 'INPUT') return element
        if (token === 'textarea' && tagName === 'TEXTAREA') return element
      }
      return null
    },
    contains(node: FakeNode | null) {
      return node !== null && (node === element || contained.has(node))
    },
  }
  return element
}

function createHarness(t: TestContext) {
  const styles: Array<{ dataset: Record<string, string>; textContent: string; remove: () => void }> = []
  const docListeners = new Map<string, Array<{ fn: (event: unknown) => void; capture: boolean }>>()
  const winListeners = new Map<string, Array<{ fn: (event: unknown) => void; capture: boolean }>>()

  let activeRange: FakeRange | null = null
  const selectionOps: string[] = []

  const selection = {
    get rangeCount() {
      return activeRange === null ? 0 : 1
    },
    get isCollapsed() {
      return activeRange === null || activeRange.collapsed
    },
    getRangeAt(index: number) {
      if (index !== 0 || activeRange === null) throw new RangeError('no range')
      return activeRange
    },
    toString() {
      return activeRange === null || activeRange.collapsed ? '' : activeRange.text
    },
    removeAllRanges() {
      selectionOps.push('removeAllRanges')
      activeRange = null
    },
    addRange(range: FakeRange) {
      selectionOps.push(`addRange:${range.text}`)
      activeRange = range
    },
  }

  const addTo = (
    bag: Map<string, Array<{ fn: (event: unknown) => void; capture: boolean }>>,
    type: string,
    fn: (event: unknown) => void,
    capture?: boolean | { capture?: boolean },
  ) => {
    const isCapture = typeof capture === 'boolean' ? capture : Boolean(capture?.capture)
    const list = bag.get(type) ?? []
    list.push({ fn, capture: isCapture })
    bag.set(type, list)
  }

  const removeFrom = (
    bag: Map<string, Array<{ fn: (event: unknown) => void; capture: boolean }>>,
    type: string,
    fn: (event: unknown) => void,
    capture?: boolean | { capture?: boolean },
  ) => {
    const isCapture = typeof capture === 'boolean' ? capture : Boolean(capture?.capture)
    const list = bag.get(type)
    if (!list) return
    const index = list.findIndex(entry => entry.fn === fn && entry.capture === isCapture)
    if (index >= 0) list.splice(index, 1)
  }

  const document = {
    createElement() {
      const element = {
        dataset: {} as Record<string, string>,
        textContent: '',
        remove() {
          const at = styles.indexOf(element)
          if (at >= 0) styles.splice(at, 1)
        },
      }
      return element
    },
    head: {
      appendChild(element: (typeof styles)[number]) {
        styles.push(element)
      },
    },
    getSelection: () => selection,
    addEventListener(type: string, fn: (event: unknown) => void, capture?: boolean | { capture?: boolean }) {
      addTo(docListeners, type, fn, capture)
    },
    removeEventListener(type: string, fn: (event: unknown) => void, capture?: boolean | { capture?: boolean }) {
      removeFrom(docListeners, type, fn, capture)
    },
  }

  const window = {
    addEventListener(type: string, fn: (event: unknown) => void, capture?: boolean | { capture?: boolean }) {
      addTo(winListeners, type, fn, capture)
    },
    removeEventListener(type: string, fn: (event: unknown) => void, capture?: boolean | { capture?: boolean }) {
      removeFrom(winListeners, type, fn, capture)
    },
  }

  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const prevDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'window', { value: window, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true, writable: true })

  let restored = false
  const restoreGlobals = () => {
    if (restored) return
    restored = true
    if (prevWindow !== undefined) Object.defineProperty(globalThis, 'window', prevWindow)
    else Reflect.deleteProperty(globalThis, 'window')
    if (prevDocument !== undefined) Object.defineProperty(globalThis, 'document', prevDocument)
    else Reflect.deleteProperty(globalThis, 'document')
  }

  const ctx = createTestContext()
  bundle.plugin.apply(ctx)
  const dispose = () => {
    ctx.disposeSync()
    ctx.assertClean()
    restoreGlobals()
  }
  t.after(dispose)

  const dispatchPointerDown = (event: {
    button: number
    ctrlKey?: boolean
    clientX: number
    clientY: number
    target?: unknown
  }) => {
    const payload = { ctrlKey: false, ...event }
    for (const { fn } of [...(docListeners.get('pointerdown') ?? [])]) fn(payload)
  }

  const dispatchPointerCancel = () => {
    for (const { fn } of [...(docListeners.get('pointercancel') ?? [])]) fn({})
  }

  const dispatchContextMenu = (options: {
    button?: number
    clientX?: number
    clientY?: number
    target?: unknown
    defaultPrevented?: boolean
  } = {}) => {
    const event = {
      button: options.button ?? 2,
      clientX: options.clientX ?? 100,
      clientY: options.clientY ?? 100,
      target: options.target ?? makeElement(),
      defaultPrevented: options.defaultPrevented ?? false,
      preventDefault() {
        event.defaultPrevented = true
      },
    }
    for (const { fn } of [...(docListeners.get('contextmenu') ?? [])]) fn(event)
    for (const { fn } of [...(winListeners.get('contextmenu') ?? [])]) fn(event)
    return event
  }

  return {
    bundle,
    styles,
    ctx,
    dispose,
    document,
    window,
    docListeners,
    winListeners,
    selectionOps,
    getActiveRange: () => activeRange,
    setActiveRange: (range: FakeRange | null) => {
      activeRange = range
    },
    dispatchPointerDown,
    dispatchPointerCancel,
    dispatchContextMenu,
  }
}

test('mounts control user-select style and cleans up style and listeners on disposal', t => {
  const h = createHarness(t)
  assert.equal(h.bundle.id, '@miorin/dsh-quiet-context-menu')
  assert.equal(h.styles.length, 1)
  assert.equal(h.styles[0]!.dataset.plugin, 'dsh-quiet-context-menu')
  assert.match(h.styles[0]!.textContent, /:where\(/)
  assert.match(h.styles[0]!.textContent, /user-select:\s*none/)
  assert.equal(h.ctx.activeEffectCount, 1)

  h.dispose()
  assert.equal(h.styles.length, 0)
  assert.equal(h.docListeners.get('pointerdown')?.length ?? 0, 0)
  assert.equal(h.docListeners.get('pointercancel')?.length ?? 0, 0)
  assert.equal(h.winListeners.get('contextmenu')?.length ?? 0, 0)

  const afterDispose = h.dispatchContextMenu({ clientX: 50, clientY: 50 })
  assert.equal(afterDispose.defaultPrevented, false)
})

test('suppresses macOS right-click auto-word-selection and clears bogus highlight', t => {
  const h = createHarness(t)
  const target = makeElement({ tagName: 'P' })

  h.setActiveRange(null)
  h.dispatchPointerDown({ button: 2, clientX: 120, clientY: 80, target })

  // Simulate macOS Blink selecting the word under cursor before dispatching contextmenu.
  h.setActiveRange(makeRange({
    text: 'Settings',
    rects: [{ left: 100, top: 70, right: 160, bottom: 90, width: 60, height: 20 }],
  }))

  const event = h.dispatchContextMenu({ button: 2, clientX: 120, clientY: 80, target })
  assert.equal(event.defaultPrevented, true)
  assert.equal(h.getActiveRange(), null)
  assert.deepEqual(h.selectionOps, ['removeAllRanges'])
})

test('suppresses macOS Control+Click without pre-existing selection', t => {
  const h = createHarness(t)
  const target = makeElement({ tagName: 'SPAN' })

  h.setActiveRange(null)
  h.dispatchPointerDown({ button: 0, ctrlKey: true, clientX: 60, clientY: 40, target })
  h.setActiveRange(makeRange({
    text: 'Label',
    rects: [{ left: 50, top: 30, right: 90, bottom: 50, width: 40, height: 20 }],
  }))

  const event = h.dispatchContextMenu({ button: 2, clientX: 60, clientY: 40, target })
  assert.equal(event.defaultPrevented, true)
  assert.equal(h.getActiveRange(), null)
})

test('suppresses off-selection right-click and restores the earlier manual selection', t => {
  const h = createHarness(t)
  const manualContainer = { isConnected: true }
  const manualRange = makeRange({
    text: 'important paragraph',
    rects: [{ left: 20, top: 20, right: 180, bottom: 40, width: 160, height: 20 }],
    container: manualContainer,
  })
  h.setActiveRange(manualRange)

  // Right-click far from the manual selection.
  h.dispatchPointerDown({ button: 2, clientX: 400, clientY: 320 })
  // Simulate Blink changing selection to another word under pointer.
  h.setActiveRange(makeRange({
    text: 'stray',
    rects: [{ left: 390, top: 310, right: 430, bottom: 330, width: 40, height: 20 }],
  }))

  const event = h.dispatchContextMenu({ button: 2, clientX: 400, clientY: 320 })
  assert.equal(event.defaultPrevented, true)
  assert.equal(h.getActiveRange()?.text, 'important paragraph')
  assert.deepEqual(h.selectionOps, ['removeAllRanges', 'addRange:important paragraph'])
})

test('preserves native Copy when right-clicking inside an existing manual selection (including 4px inter-line gap)', t => {
  const h = createHarness(t)
  const manualRange = makeRange({
    text: 'line one\nline two',
    rects: [
      { left: 20, top: 20, right: 160, bottom: 36, width: 140, height: 16 },
      { left: 20, top: 42, right: 140, bottom: 58, width: 120, height: 16 },
    ],
  })
  h.setActiveRange(manualRange)

  // Click at y=39, right in the 6px leading between line 1 (bottom=36) and line 2 (top=42).
  h.dispatchPointerDown({ button: 2, clientX: 80, clientY: 39 })
  const event = h.dispatchContextMenu({ button: 2, clientX: 80, clientY: 39 })

  assert.equal(event.defaultPrevented, false)
  assert.equal(h.getActiveRange()?.text, 'line one\nline two')
  assert.deepEqual(h.selectionOps, [])
})

test('respects built-in context menus and lets document dismissal listeners run before window cancels', t => {
  const h = createHarness(t)

  // 1. Already handled by React/useContextMenu.
  const handled = h.dispatchContextMenu({ defaultPrevented: true })
  assert.equal(handled.defaultPrevented, true)
  assert.deepEqual(h.selectionOps, [])

  // 2. Simulates @deepseek-ai/dsh-client-ui-context-menu's document bubble listener.
  let closedOpenDshMenu = false
  h.document.addEventListener('contextmenu', raw => {
    const ev = raw as { defaultPrevented: boolean }
    if (!ev.defaultPrevented) closedOpenDshMenu = true
  })

  h.dispatchPointerDown({ button: 2, clientX: 200, clientY: 200 })
  const outside = h.dispatchContextMenu({ button: 2, clientX: 200, clientY: 200 })
  assert.equal(closedOpenDshMenu, true, 'document listener must see defaultPrevented === false first')
  assert.equal(outside.defaultPrevented, true, 'window listener then suppresses native fallback Copy')
})

test('preserves editable controls, xterm, and readOnly controls with selection, while suppressing non-text or unselected readOnly inputs', t => {
  const h = createHarness(t)

  const allowedTargets = [
    makeElement({ tagName: 'INPUT', type: 'text' }),
    makeElement({ tagName: 'TEXTAREA' }),
    makeElement({ tagName: 'DIV', isContentEditable: true }),
    makeElement({ tagName: 'DIV', matches: ['[contenteditable]:not([contenteditable="false"])'] }),
    makeElement({ tagName: 'CANVAS', matches: ['.xterm'] }),
    makeElement({ tagName: 'INPUT', type: 'text', readOnly: true, selectionStart: 2, selectionEnd: 8 }),
    makeElement({ tagName: 'TEXTAREA', readOnly: true, selectionStart: 0, selectionEnd: 5 }),
  ]

  for (const target of allowedTargets) {
    h.dispatchPointerDown({ button: 2, clientX: 10, clientY: 10, target })
    const event = h.dispatchContextMenu({ button: 2, clientX: 10, clientY: 10, target })
    assert.equal(event.defaultPrevented, false, `expected pass-through for ${target.tagName}:${target.type ?? ''}`)
  }

  const suppressedTargets = [
    makeElement({ tagName: 'INPUT', type: 'button' }),
    makeElement({ tagName: 'INPUT', type: 'checkbox' }),
    makeElement({ tagName: 'INPUT', type: 'text', disabled: true }),
    makeElement({ tagName: 'TEXTAREA', disabled: true }),
    makeElement({ tagName: 'INPUT', type: 'text', readOnly: true, selectionStart: 3, selectionEnd: 3 }),
    makeElement({ tagName: 'TEXTAREA', readOnly: true, selectionStart: 0, selectionEnd: 0 }),
  ]

  for (const target of suppressedTargets) {
    h.dispatchPointerDown({ button: 2, clientX: 10, clientY: 10, target })
    const event = h.dispatchContextMenu({ button: 2, clientX: 10, clientY: 10, target })
    assert.equal(event.defaultPrevented, true, `expected suppression for ${target.tagName}:${target.type ?? ''}`)
  }
})

test('keyboard ContextMenu allows native Copy only when selection intersects the target', t => {
  const h = createHarness(t)
  const insideNode = { isConnected: true }
  const targetWithSelection = makeElement({ tagName: 'DIV', containedNodes: [insideNode] })
  const unrelatedTarget = makeElement({ tagName: 'DIV' })

  h.setActiveRange(makeRange({ text: 'selected', container: insideNode }))

  const allowed = h.dispatchContextMenu({ button: 0, clientX: 0, clientY: 0, target: targetWithSelection })
  assert.equal(allowed.defaultPrevented, false)

  const suppressedOutside = h.dispatchContextMenu({ button: 0, clientX: 0, clientY: 0, target: unrelatedTarget })
  assert.equal(suppressedOutside.defaultPrevented, true)

  h.setActiveRange(null)
  const suppressedEmpty = h.dispatchContextMenu({ button: 0, clientX: 0, clientY: 0, target: targetWithSelection })
  assert.equal(suppressedEmpty.defaultPrevented, true)
})
