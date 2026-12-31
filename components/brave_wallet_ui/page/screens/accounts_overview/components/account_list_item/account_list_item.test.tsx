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
import {
  mockAccount,
  mockPolkadotAccount,
  mockZecAccount,
} from '$wallet/common/constants/mocks'
import {
  mockShieldedZCashAccountInfo, //
} from '$wallet/stories/mock-data/mock-zcash-account-info'

// components
import { AccountListItem } from './account_list_item'

const mockUseAccountSyncStatus = jest.fn()

jest.mock('$wallet/common/hooks/use_is_account_syncing', () => ({
  useAccountSyncStatus: (accountId?: BraveWallet.AccountId) =>
    mockUseAccountSyncStatus(accountId),
}))

const renderItem = async (
  account: BraveWallet.AccountInfo,
  { isShielded = false, isSyncing = false } = {},
) => {
  mockUseAccountSyncStatus.mockImplementation((accountId) => ({
    isSyncing: isSyncing && accountId === account.accountId,
  }))
  const store = createMockStore({
    walletStateOverride: { isZCashShieldedTransactionsEnabled: true },
  })
  const { zcashWalletService } = getAPIProxy()
  if (isShielded) {
    zcashWalletService.getZCashAccountInfo = async () => ({
      accountInfo: mockShieldedZCashAccountInfo,
    })
  }
  await act(async () =>
    render(
      <AccountListItem
        account={account}
        onClick={() => {}}
        tokenBalancesRegistry={undefined}
        isLoadingBalances={false}
        spotPrices={undefined}
        isLoadingSpotPrices={false}
        isShieldingAvailable={false}
      />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
}

const queryCopyButton = () =>
  screen.queryByLabelText(S.BRAVE_WALLET_COPY_ADDRESS_OF_ACCOUNT)

describe('AccountListItem', () => {
  it('has a copy button', async () => {
    await renderItem(mockAccount)
    expect(queryCopyButton()).toBeVisible()
  })

  it('has no copy button if the address depends on the network', async () => {
    await renderItem(mockPolkadotAccount)
    expect(queryCopyButton()).toBeNull()
  })

  it.each([
    [{ isSyncing: true }, null],
    [{ isShielded: true }, S.BRAVE_WALLET_OUT_OF_SYNC_TITLE],
    [
      { isShielded: true, isSyncing: true },
      S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON_IN_PROGRESS,
    ],
  ])('shows the sync status of a Zcash account %j', async (state, status) => {
    await renderItem(mockZecAccount, state)
    for (const text of [
      S.BRAVE_WALLET_OUT_OF_SYNC_TITLE,
      S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON_IN_PROGRESS,
    ]) {
      expect(screen.queryByText(text) !== null).toBe(text === status)
    }
  })
})
