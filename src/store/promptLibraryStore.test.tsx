// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from '../store'
import { usePromptLibrary } from './promptLibraryStore'
import PromptLibrary from '../components/PromptLibrary'

describe('promptLibraryStore', () => {
  let root: Root | null = null
  let host: HTMLDivElement | null = null
  let dialogsRoot: HTMLDivElement | null = null
  const initialEpoch = useStore.getState().privacyModeEpoch

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    usePromptLibrary.getState().setOpen(false)
    dialogsRoot = document.createElement('div')
    dialogsRoot.id = 'app-dialogs'
    document.body.appendChild(dialogsRoot)
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })

  afterEach(() => {
    if (root) act(() => root?.unmount())
    host?.remove()
    dialogsRoot?.remove()
    usePromptLibrary.getState().setOpen(false)
    useStore.setState({ privacyModeEpoch: initialEpoch })
    vi.unstubAllGlobals()
  })

  it('opens and closes cleanly and auto-closes when privacyModeEpoch changes', () => {
    usePromptLibrary.getState().setOpen(true)
    expect(usePromptLibrary.getState().open).toBe(true)

    act(() => {
      root?.render(<PromptLibrary key={`templates-${initialEpoch}`} />)
    })

    act(() => {
      useStore.setState({ privacyModeEpoch: initialEpoch + 1 })
      root?.render(<PromptLibrary key={`templates-${initialEpoch + 1}`} />)
    })

    expect(usePromptLibrary.getState().open).toBe(false)
  })
})
