// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { isMac } from 'chrome://resources/js/platform.js'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { loadTimeData } from '$web-common/loadTimeData'
import { isComponentInStorybook } from '$wallet/utils/string-utils'

let touchIdHandler: BraveWallet.WalletTouchIdHandlerRemote | undefined

// Only Macs have this interface, so it must not be requested elsewhere.
const getTouchIdHandler = () => {
  touchIdHandler ??= BraveWallet.WalletTouchIdHandler.getRemote()
  return touchIdHandler
}

/** Unlocks the wallet with a fingerprint. Only Macs support it. */
export const useTouchId = () => {
  // state
  const [status, setStatus] = React.useState({
    isAvailable: false,
    isEnabled: false,
  })

  // methods
  const refresh = React.useCallback(async (signal?: AbortSignal) => {
    // An iPad can call itself a Mac.
    if (
      !isMac
      || loadTimeData.getBoolean('isIOS')
      || isComponentInStorybook()
    ) {
      return
    }
    const newStatus = await getTouchIdHandler().getStatus()
    if (!signal?.aborted) {
      setStatus(newStatus)
    }
  }, [])

  const enable = React.useCallback(async (password: string) => {
    try {
      const { success } = await getTouchIdHandler().enable(password)
      return success
    } catch {
      return false
    }
  }, [])

  const disable = React.useCallback(async () => {
    await getTouchIdHandler().disable()
    await refresh()
  }, [refresh])

  const unlock = React.useCallback(async () => {
    const { result } = await getTouchIdHandler().unlock()
    await refresh()
    return result
  }, [refresh])

  // effects
  React.useEffect(() => {
    const controller = new AbortController()
    refresh(controller.signal)
    return () => controller.abort()
  }, [refresh])

  return { ...status, enable, disable, unlock }
}
