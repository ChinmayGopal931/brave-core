// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { configureStore } from '@reduxjs/toolkit'
import { waitFor } from '@testing-library/react'

// constants
import { LOCAL_STORAGE_KEYS } from '../constants/local-storage-keys'

// actions
import * as WalletActions from '../actions/wallet_actions'

// async
import { listenerMiddleware } from './listenerMiddleware'
import './handlers'

const mockGetWalletInfo = jest.fn()

jest.mock('./bridge', () => ({
  __esModule: true,
  default: () => ({
    walletHandler: { getWalletInfo: mockGetWalletInfo },
    keyringService: { getAllAccounts: async () => ({ allAccounts: [] }) },
  }),
}))

const initializeWallet = async (isWalletCreated: boolean) => {
  mockGetWalletInfo.mockResolvedValue({
    walletInfo: { isWalletCreated, isWalletLocked: true },
  })
  const onInitialized = jest.fn()
  const store = configureStore({
    reducer: (state = {}, action) => {
      if (WalletActions.initialized.match(action)) {
        onInitialized()
      }
      return state
    },
    middleware: [listenerMiddleware.middleware],
  })
  store.dispatch(WalletActions.initialize())
  await waitFor(() => expect(onInitialized).toHaveBeenCalled())
}

describe('initialize', () => {
  it.each([
    LOCAL_STORAGE_KEYS.HAS_PRIVATE_BALANCE,
    LOCAL_STORAGE_KEYS.PENDING_GASLESS_SWAPS,
  ])('clears %s when the wallet was reset', async (key) => {
    window.localStorage.setItem(key, 'true')

    await initializeWallet(true)
    expect(window.localStorage.getItem(key)).toBe('true')

    await initializeWallet(false)
    expect(window.localStorage.getItem(key)).toBeNull()
  })
})
