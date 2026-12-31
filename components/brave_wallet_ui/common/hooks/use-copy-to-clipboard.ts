// Copyright (c) 2022 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// you can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// utils
import { copyToClipboard } from '../../utils/copy-to-clipboard'
import {
  useCopyToClipboardConfidentiallyMutation, //
} from '../slices/api.slice'

const temporaryCopyTimeout = 5000 // 5s
const copiedMessageTimeout = 1500 // 1.5s

const useClipboardWriter = (isConfidential: boolean) => {
  const [writeConfidentially] = useCopyToClipboardConfidentiallyMutation()

  return React.useCallback(
    async (text: string) => {
      if (isConfidential) {
        const result = await writeConfidentially({ text })
        return 'data' in result && result.data
      }
      return copyToClipboard(text)
    },
    [isConfidential, writeConfidentially],
  )
}

export const useTemporaryCopyToClipboard = (
  timeoutMs: number = temporaryCopyTimeout,
  isConfidential = false,
) => {
  const write = useClipboardWriter(isConfidential)
  const [isCopied, setIsCopied] = React.useState(false)

  const temporaryCopyToClipboard = React.useCallback(
    async (value: string) => {
      if (await write(value)) {
        setIsCopied(true)
      }
    },
    [write],
  )

  React.useEffect(() => {
    if (!isCopied) {
      return
    }

    const timer = window.setTimeout(async () => {
      await write('')
      setIsCopied(false)
    }, timeoutMs)
    return () => clearTimeout(timer)
  }, [isCopied, timeoutMs, write])

  return {
    temporaryCopyToClipboard,
    isCopied,
  }
}

export const useCopyToClipboard = (
  timeoutMs = copiedMessageTimeout,
  isConfidential = false,
) => {
  const write = useClipboardWriter(isConfidential)
  const [copyResult, setCopyResult] = React.useState<boolean>()
  const request = React.useRef(0)

  const resetCopyState = React.useCallback(() => {
    ++request.current
    setCopyResult(undefined)
  }, [])

  const copy = React.useCallback(
    async (value: string) => {
      resetCopyState()
      const current = request.current
      const copied = await write(value)
      if (current === request.current) {
        setCopyResult(copied)
      }
      return copied
    },
    [resetCopyState, write],
  )

  React.useEffect(() => {
    if (!copyResult) {
      return
    }

    const timer = window.setTimeout(resetCopyState, timeoutMs)
    return () => clearTimeout(timer)
  }, [copyResult, resetCopyState, timeoutMs])

  return {
    copyToClipboard: copy,
    resetCopyState,
    isCopied: copyResult === true,
    hasCopyFailed: copyResult === false,
  }
}
