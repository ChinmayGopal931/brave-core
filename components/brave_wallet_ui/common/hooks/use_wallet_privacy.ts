// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { isPrivacyPageAvailable } from '$wallet/utils/feature_utils'
import { isComponentInStorybook } from '$wallet/utils/string-utils'

const REFRESH_INTERVAL_MS = 2000

export interface WalletTorState {
  /** Undefined until the browser has answered. */
  torStatus?: BraveWallet.WalletTorStatus
  isLockdownModeOn: boolean
}

let walletPrivacyHandler: BraveWallet.WalletPrivacyHandlerRemote | undefined

/** The browser only keeps the newest connection of a page, so share it. */
export const getWalletPrivacyHandler = () => {
  walletPrivacyHandler ??= BraveWallet.WalletPrivacyHandler.getRemote()
  return walletPrivacyHandler
}

/** Storybook and iOS don't have this interface, and would never answer. */
export const hasWalletPrivacyHandler = () =>
  !isComponentInStorybook() && isPrivacyPageAvailable()

/**
 * Calls back with the present state and with each change. Returns a function
 * that ends this.
 */
export const observeWalletTorState = (
  onChanged: (state: WalletTorState) => void,
) => {
  // A change can come before the answer, which is old then.
  let isAnswerNeeded = true
  const observer = new BraveWallet.WalletPrivacyObserverReceiver({
    onTorStatusChanged: (torStatus, isLockdownModeOn) => {
      isAnswerNeeded = false
      onChanged({ torStatus, isLockdownModeOn })
    },
  })
  const handler = getWalletPrivacyHandler()
  handler.addObserver(observer.$.bindNewPipeAndPassRemote())
  handler.getTorStatus().then(({ status, isLockdownModeOn }) => {
    if (isAnswerNeeded) {
      onChanged({ torStatus: status, isLockdownModeOn })
    }
  })
  return () => {
    isAnswerNeeded = false
    observer.$.close()
  }
}

/** Whether the wallet can't use servers that it only reaches without Tor. */
export const isWalletLockdownModeOn = async () =>
  hasWalletPrivacyHandler()
  && (await getWalletPrivacyHandler().getTorStatus()).isLockdownModeOn

/** Which servers got requests of the wallet since the browser started. */
export const useWalletServerLogs = () => {
  // state
  const [serverLogs, setServerLogs] = React.useState<
    BraveWallet.WalletServerLog[]
  >([])

  // effects
  React.useEffect(() => {
    let isActive = true
    const refresh = async () => {
      const { logs } = await getWalletPrivacyHandler().getServerLogs()
      if (isActive) {
        setServerLogs(logs)
      }
    }
    refresh()
    const interval = setInterval(refresh, REFRESH_INTERVAL_MS)
    return () => {
      isActive = false
      clearInterval(interval)
    }
  }, [])

  return serverLogs
}

/**
 * The IP address that servers see in requests about the account, or in all
 * other requests if there is no account. With Tor, each account has its own
 * path, but two paths can end at the same address. Null if there is no answer.
 */
export const getWalletIpAddress = async (accountUniqueKey: string | null) => {
  const { ipAddress } =
    await getWalletPrivacyHandler().getIpAddress(accountUniqueKey)
  return ipAddress
}

export const setWalletUseTor = (useTor: boolean) => {
  getWalletPrivacyHandler().setUseTor(useTor)
}

export const setWalletLockdownMode = (isOn: boolean) => {
  getWalletPrivacyHandler().setLockdownMode(isOn)
}
