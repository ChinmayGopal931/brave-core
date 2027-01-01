// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import getAPIProxy from '../async/bridge'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount, mockZecAccount } from '../constants/mocks'

// hooks
import { useReceivedPayments } from './use_received_payments'

let mockObserver: BraveWallet.ZCashWalletServiceObserverInterface

jest.mock('$wallet/utils/string-utils', () => ({
  ...jest.requireActual('$wallet/utils/string-utils'),
  isComponentInStorybook: () => false,
}))

jest.mock('$wallet/constants/types', () => {
  const actual = jest.requireActual('$wallet/constants/types')
  class FakeZCashWalletServiceObserverReceiver {
    constructor(impl: BraveWallet.ZCashWalletServiceObserverInterface) {
      mockObserver = impl
    }
    $ = { bindNewPipeAndPassRemote: () => ({}), close: () => {} }
  }
  return {
    ...actual,
    BraveWallet: {
      ...actual.BraveWallet,
      ZCashWalletServiceObserverReceiver:
        FakeZCashWalletServiceObserverReceiver,
    },
  }
})

const TX_ID = '912abf1e9339aa7f1cd75fecf8ae92f0089fad0f559f55713363474fbe1f206a'

const testnetAccount: BraveWallet.AccountInfo = {
  ...mockZecAccount,
  accountId: {
    ...mockZecAccount.accountId,
    keyringId: BraveWallet.KeyringId.kZCashTestnet,
    uniqueKey: 'testnet',
  },
}

const renderReceivedPayments = (isZCashShieldedTransactionsEnabled = true) => {
  const store = createMockStore({
    walletStateOverride: { isZCashShieldedTransactionsEnabled },
  })
  const { zcashWalletService } = getAPIProxy()
  zcashWalletService.addObserver = jest.fn()
  const getReceivedPayments = jest.fn().mockResolvedValue({
    payments: [
      {
        txId: TX_ID,
        zcashTokenType: BraveWallet.ZCashTokenType.kIronwood,
        amount: BigInt(12345678),
        blockTime: { msec: 1000 },
      },
    ],
    errorMessage: null,
  })
  zcashWalletService.getReceivedPayments = getReceivedPayments
  const { result } = renderHook(
    () => useReceivedPayments([mockAccount, mockZecAccount, testnetAccount]),
    renderHookOptionsWithMockStore(store),
  )
  return { getReceivedPayments, result }
}

describe('useReceivedPayments', () => {
  it('gets the payments of all Zcash accounts', async () => {
    const { getReceivedPayments, result } = renderReceivedPayments()

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const payment = {
      zcashTokenType: BraveWallet.ZCashTokenType.kIronwood,
      txHash: TX_ID,
      amount: '12345678',
      createdTime: { msec: 1000 },
    }
    expect(result.current.receivedPayments).toEqual([
      {
        ...payment,
        id: `${mockZecAccount.accountId.uniqueKey}-3-${TX_ID}`,
        toAccountId: mockZecAccount.accountId,
        chainId: BraveWallet.Z_CASH_MAINNET,
      },
      {
        ...payment,
        id: `testnet-3-${TX_ID}`,
        toAccountId: testnetAccount.accountId,
        chainId: BraveWallet.Z_CASH_TESTNET,
      },
    ])
    expect(getReceivedPayments).toHaveBeenCalledTimes(2)
  })

  it('gets them again after a sync of any account', async () => {
    const { getReceivedPayments, result } = renderReceivedPayments()
    await waitFor(() => expect(result.current.receivedPayments).toHaveLength(2))

    getReceivedPayments.mockResolvedValue({ payments: [], errorMessage: null })
    await act(async () => mockObserver.onSyncStop(testnetAccount.accountId))
    await waitFor(() => expect(result.current.receivedPayments).toHaveLength(0))
  })

  it("doesn't ask for them without shielded transactions", async () => {
    const { getReceivedPayments, result } = renderReceivedPayments(false)

    expect(result.current).toEqual({ receivedPayments: [], isLoading: false })
    expect(getReceivedPayments).not.toHaveBeenCalled()
  })
})
