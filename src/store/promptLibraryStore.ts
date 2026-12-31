import { create } from 'zustand'
import { dismissAllTooltips } from '../lib/tooltipDismiss'

interface PromptLibraryState {
  open: boolean
  setOpen: (open: boolean) => void
}

// 提示词模板库开关状态独立维护，避免改动上游主 store 结构。
export const usePromptLibrary = create<PromptLibraryState>((set) => ({
  open: false,
  setOpen: (open) => {
    if (open) dismissAllTooltips()
    set({ open })
  },
}))
