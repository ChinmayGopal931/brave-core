// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../../../common/async/bridge'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockZecAccount } from '$wallet/common/constants/mocks'
import {
  mockShieldedZCashAccountInfo, //
} from '$wallet/stories/mock-data/mock-zcash-account-info'

// components
import { AssetGroupContainer } from './asset_group_container'

const mockUseIsAccountSyncing = jest.fn()

jest.mock('$wallet/common/hooks/use_is_account_syncing', () => ({
  useAccountSyncStatus: (accountId?: BraveWallet.AccountId) => ({
    isSyncing: mockUseIsAccountSyncing(accountId),
  }),
  useIsAccountSyncing: (accountId?: BraveWallet.AccountId) =>
    mockUseIsAccountSyncing(accountId),
}))

const renderGroup = async ({
  accountInfo = mockShieldedZCashAccountInfo,
  chainTip = 1000,
  isSyncing = false,
}: {
  accountInfo?: BraveWallet.ZCashAccountInfo
  chainTip?: number
  isSyncing?: boolean
}) => {
  mockUseIsAccountSyncing.mockImplementation(
    (accountId) => isSyncing && accountId === mockZecAccount.accountId,
  )
  const store = createMockStore({
    walletStateOverride: { isZCashShieldedTransactionsEnabled: true },
  })
  Object.assign(getAPIProxy().zcashWalletService, {
    getChainTipStatus: async () => ({
      status: { chainTip, latestScannedBlock: 1000 },
      errorMessage: null,
    }),
    getZCashAccountInfo: async () => ({ accountInfo }),
  })
  await act(async () =>
    render(
      <AssetGroupContainer
        account={mockZecAccount}
        balance=''
      />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
}

describe('AssetGroupContainer', () => {
  it.each([
    [{ chainTip: 1005 }, null],
    [{ chainTip: 3000 }, S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON],
    [{ isSyncing: true }, S.BRAVE_WALLET_PAUSE],
    [
      {
        accountInfo: {
          ...mockShieldedZCashAccountInfo,
          accountShieldBirthday: undefined,
        },
        chainTip: 3000,
        isSyncing: true,
      },
      null,
    ],
  ])('shows the sync status that matters: %j', async (state, button) => {
    await renderGroup(state)
    for (const text of [
      S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON,
      S.BRAVE_WALLET_PAUSE,
    ]) {
      expect(screen.queryByText(text) !== null).toBe(text === button)
    }
  })
})
