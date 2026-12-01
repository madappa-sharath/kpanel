import { JSDOM } from 'jsdom'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { createElement, type ReactNode } from 'react'

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}

const SKIP_KEYS = new Set([
  'undefined',
  'NaN',
  'Infinity',
  'eval',
  'Function',
  'Object',
  'Array',
  'String',
  'Number',
  'Boolean',
  'Symbol',
  'BigInt',
  'Error',
  'TypeError',
  'RangeError',
  'SyntaxError',
  'ReferenceError',
  'URIError',
  'EvalError',
  'Promise',
  'Map',
  'Set',
  'WeakMap',
  'WeakSet',
  'RegExp',
  'Date',
  'Math',
  'JSON',
  'Reflect',
  'Proxy',
  'ArrayBuffer',
  'DataView',
  'Int8Array',
  'Uint8Array',
  'Uint8ClampedArray',
  'Int16Array',
  'Uint16Array',
  'Int32Array',
  'Uint32Array',
  'Float32Array',
  'Float64Array',
  'BigInt64Array',
  'BigUint64Array',
  'console',
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'queueMicrotask',
  'structuredClone',
  'fetch',
  'Headers',
  'Request',
  'Response',
  'URL',
  'URLSearchParams',
  'crypto',
  'performance',
])

const FORCE_WINDOW_KEYS = [
  'window',
  'self',
  'document',
  'navigator',
  'location',
  'history',
  'Event',
  'EventTarget',
  'CustomEvent',
  'UIEvent',
  'MouseEvent',
  'KeyboardEvent',
  'FocusEvent',
  'InputEvent',
  'AbortController',
  'AbortSignal',
  'HTMLElement',
  'Element',
  'Node',
]

let installed = false

export function setupDom() {
  if (installed) return
  installed = true

  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'http://localhost:3000/',
    pretendToBeVisual: true,
  })

  const win = dom.window as unknown as Record<string, unknown>
  const forced = new Set(FORCE_WINDOW_KEYS)

  for (const key of Object.getOwnPropertyNames(win)) {
    if (SKIP_KEYS.has(key) && !forced.has(key)) continue
    if (key in globalThis && !forced.has(key)) {
      continue
    }
    try {
      const desc = Object.getOwnPropertyDescriptor(win, key)
      if (!desc) continue
      Object.defineProperty(globalThis, key, {
        value: win[key],
        configurable: true,
        writable: true,
      })
    } catch {
      // Ignore non-configurable host globals.
    }
  }

  Object.defineProperty(globalThis, 'window', {
    value: dom.window,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, 'document', {
    value: dom.window.document,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true,
    writable: true,
  })

  if (!('PointerEvent' in globalThis)) {
    Object.defineProperty(globalThis, 'PointerEvent', {
      value: dom.window.MouseEvent,
      configurable: true,
      writable: true,
    })
  }

  Object.defineProperty(dom.window, 'matchMedia', {
    writable: true,
    value: () => ({
      matches: false,
      media: '',
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
  Object.defineProperty(globalThis, 'matchMedia', {
    writable: true,
    configurable: true,
    value: dom.window.matchMedia,
  })

  globalThis.__UI_SDK_STRICT__ = true

  // Required jsdom stubs for ui-sdk popups, focus, and sizing.
  dom.window.scrollTo = () => {}
  dom.window.HTMLElement.prototype.showPopover = function () {}
  dom.window.HTMLElement.prototype.hidePopover = function () {}
  dom.window.Element.prototype.getAnimations = () => []
  dom.window.Element.prototype.scrollIntoView = function () {}
  dom.window.Element.prototype.checkVisibility = () => true
  dom.window.Element.prototype.getClientRects = () =>
    [] as unknown as DOMRectList
  dom.window.document.elementFromPoint = () => null
  dom.window.document.elementsFromPoint = () => []
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  dom.window.document.head.append(
    Object.assign(dom.window.document.createElement('style'), {
      textContent: '[popover] { display: block !important }',
    }),
  )
}

setupDom()

export function createTestRouter(
  renderElement: () => ReactNode,
  initialPath = '/',
) {
  const rootRoute = createRootRoute({
    component: () => renderElement(),
  })
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
  return {
    router,
    Provider: () => createElement(RouterProvider, { router }),
  }
}
