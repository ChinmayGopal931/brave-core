// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import { LOCAL_STORAGE_KEYS } from '../constants/local-storage-keys'

const WAITING_INTERVAL_MS = 3000
const IDLE_INTERVAL_MS = 20000

let walletShieldHandler: BraveWallet.WalletShieldHandlerRemote | undefined

/** The browser only keeps the newest connection of a page, so share it. */
export const getWalletShieldHandler = () => {
  walletShieldHandler ??= BraveWallet.WalletShieldHandler.getRemote()
  return walletShieldHandler
}

/** Returns nothing if the balance can't be read at the moment. */
const getBalance = async () => {
  try {
    const { balance } = await getWalletShieldHandler().getBalance()
    return balance
  } catch {
    return undefined
  }
}

const rememberPrivateBalance = (balance: BraveWallet.ShieldedBalance) => {
  const hasFunds = balance.totals
    ? balance.totals.ready !== '0' || balance.totals.waiting !== '0'
    : balance.notes.some(({ value }) => value !== '0')
  if (!hasFunds) {
    window.localStorage.removeItem(LOCAL_STORAGE_KEYS.HAS_PRIVATE_BALANCE)
  } else {
    window.localStorage.setItem(LOCAL_STORAGE_KEYS.HAS_PRIVATE_BALANCE, 'true')
  }
}

/**
 * Finds the private balance and keeps it up to date. It checks more often while
 * something is about to change.
 */
export const useShieldedBalance = (isExpectingChange: boolean) => {
  // state
  const [balance, setBalance] = React.useState<BraveWallet.ShieldedBalance>()
  const [isUnavailable, setIsUnavailable] = React.useState(false)
  const [refreshCount, setRefreshCount] = React.useState(0)

  // methods
  const refresh = React.useCallback(
    () => setRefreshCount((count) => count + 1),
    [],
  )

  // effects
  React.useEffect(() => {
    let isActive = true
    let timer: ReturnType<typeof setTimeout>
    const readBalance = async () => {
      const newBalance = await getBalance()
      if (!isActive) {
        return
      }
      setIsUnavailable(!newBalance)
      if (newBalance) {
        setBalance(newBalance)
        rememberPrivateBalance(newBalance)
      }
      // A slow sync must not race the next read of the approval list.
      const isWaiting = newBalance?.totals && newBalance.totals.waiting !== '0'
      timer = setTimeout(
        readBalance,
        isExpectingChange || isWaiting ? WAITING_INTERVAL_MS : IDLE_INTERVAL_MS,
      )
    }
    readBalance()
    return () => {
      isActive = false
      clearTimeout(timer)
    }
  }, [isExpectingChange, refreshCount])

  return { balance, isUnavailable, refresh }
}
