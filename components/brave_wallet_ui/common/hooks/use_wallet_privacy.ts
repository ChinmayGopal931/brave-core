// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

const REFRESH_INTERVAL_MS = 2000

let walletPrivacyHandler: BraveWallet.WalletPrivacyHandlerRemote | undefined

/** The browser only keeps the newest connection of a page, so share it. */
export const getWalletPrivacyHandler = () => {
  walletPrivacyHandler ??= BraveWallet.WalletPrivacyHandler.getRemote()
  return walletPrivacyHandler
}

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
