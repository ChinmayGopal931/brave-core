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
import { useGetChainTipStatusQuery } from '../slices/api.slice'
import { useAccountSyncStatus } from './use_is_account_syncing'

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

const { accountId } = mockZecAccount
const otherAccountId = mockAccount.accountId

const syncStatus: BraveWallet.ZCashShieldSyncStatus = {
  startBlock: 0,
  endBlock: 4096,
  totalRanges: 4,
  scannedRanges: 1,
  notesFound: 0,
  spendableBalance: BigInt(0),
}

const renderSyncStatus = () => {
  const store = createMockStore({})
  getAPIProxy().zcashWalletService.addObserver = jest.fn()
  return renderHook(useAccountSyncStatus, {
    ...renderHookOptionsWithMockStore(store),
    initialProps: accountId,
  })
}

describe('useAccountSyncStatus', () => {
  it('ends the sync when it fails, until the next one starts', async () => {
    const { result } = renderSyncStatus()

    await act(async () => mockObserver.onSyncStart(accountId))
    await act(async () =>
      mockObserver.onSyncStatusUpdate(accountId, syncStatus),
    )
    expect(result.current).toEqual({
      isSyncing: true,
      syncStatus,
      hasSyncFailed: false,
    })

    await act(async () => mockObserver.onSyncError(accountId, 'error'))
    expect(result.current).toEqual({
      isSyncing: false,
      syncStatus: undefined,
      hasSyncFailed: true,
    })

    await act(async () => mockObserver.onSyncStart(accountId))
    expect(result.current).toEqual({
      isSyncing: true,
      syncStatus: undefined,
      hasSyncFailed: false,
    })
  })

  it('keeps the syncs of several accounts apart', async () => {
    const { rerender, result } = renderSyncStatus()

    await act(async () =>
      mockObserver.onSyncStatusUpdate(accountId, syncStatus),
    )
    await act(async () => mockObserver.onSyncError(otherAccountId, 'error'))
    expect(result.current.syncStatus).toBe(syncStatus)
    expect(result.current.hasSyncFailed).toBe(false)

    rerender(otherAccountId)
    expect(result.current).toEqual({
      isSyncing: false,
      syncStatus: undefined,
      hasSyncFailed: true,
    })

    await act(async () => mockObserver.onSyncStop(accountId))
    rerender(accountId)
    expect(result.current.isSyncing).toBe(false)
  })

  it('updates how many blocks the account is behind', async () => {
    const store = createMockStore({})
    const { zcashWalletService } = getAPIProxy()
    zcashWalletService.addObserver = jest.fn()
    zcashWalletService.getChainTipStatus = jest.fn().mockResolvedValue({
      status: { latestScannedBlock: 0, chainTip: 4000 },
      errorMessage: null,
    })
    const { result } = renderHook(() => {
      useAccountSyncStatus(accountId)
      return useGetChainTipStatusQuery(accountId).data
    }, renderHookOptionsWithMockStore(store))
    await waitFor(() => expect(result.current?.chainTip).toBe(4000))

    await act(async () =>
      mockObserver.onSyncStatusUpdate(accountId, syncStatus),
    )
    expect(result.current).toEqual({ latestScannedBlock: 1023, chainTip: 4096 })
  })
})
