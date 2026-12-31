// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { clickButton } from '$wallet/utils/nala_test_utils'
import { copyToClipboard } from '$wallet/utils/copy-to-clipboard'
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

jest.mock('$wallet/utils/copy-to-clipboard')

const mockUseAccountSyncStatus = jest.fn()

jest.mock('$wallet/common/hooks/use_is_account_syncing', () => ({
  useAccountSyncStatus: (accountId?: BraveWallet.AccountId) =>
    mockUseAccountSyncStatus(accountId),
}))

const renderItem = async (
  account: BraveWallet.AccountInfo,
  { isShielded = false, isSyncing = false } = {},
  beforeRender?: () => void,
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
  beforeRender?.()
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
  beforeEach(() => {
    jest.mocked(copyToClipboard).mockReset().mockResolvedValue(true)
  })

  it('has a copy button', async () => {
    await renderItem(mockAccount)
    expect(queryCopyButton()).toBeVisible()
  })

  it('has no copy button if the address depends on the network', async () => {
    await renderItem(mockPolkadotAccount)
    expect(queryCopyButton()).toBeNull()
  })

  it('waits for Zcash account details before copying an address', async () => {
    // The native keyring leaves both address fields empty on a Zcash account.
    const account = {
      ...mockZecAccount,
      address: '',
      accountId: { ...mockZecAccount.accountId, address: '' },
    }
    let resolveAccount!: (result: {
      accountInfo: BraveWallet.ZCashAccountInfo
    }) => void
    const details = new Promise<{ accountInfo: BraveWallet.ZCashAccountInfo }>(
      (resolve) => {
        resolveAccount = resolve
      },
    )
    const getZCashAccountInfo = jest.fn().mockReturnValue(details)
    await renderItem(account, {}, () => {
      const { braveWalletService, zcashWalletService } = getAPIProxy()
      zcashWalletService.getZCashAccountInfo = getZCashAccountInfo
      braveWalletService.generateReceiveAddress = jest.fn().mockResolvedValue({
        address: 't1-transparent',
        errorMessage: null,
      })
      zcashWalletService.renewShieldedAddress = jest.fn().mockResolvedValue({
        accountInfo: {
          ...mockShieldedZCashAccountInfo,
          orchardAddress: 'u1-new',
        },
      })
    })
    expect(getZCashAccountInfo).toHaveBeenCalledWith(account.accountId)
    expect(queryCopyButton()).toBeNull()
    await act(async () => queryCopyButton()?.click())
    await act(async () =>
      resolveAccount({ accountInfo: mockShieldedZCashAccountInfo }),
    )
    expect(copyToClipboard).not.toHaveBeenCalledWith('t1-transparent')

    await act(async () => queryCopyButton()?.click())
    expect(copyToClipboard).toHaveBeenCalledWith('u1-new')
  })

  it.each(['null', 'rejection'])(
    'requires a successful retry after a %s account response',
    async (outcome) => {
      const query = jest
        .fn()
        .mockResolvedValue({ accountInfo: mockShieldedZCashAccountInfo })
      if (outcome === 'rejection') {
        query.mockRejectedValueOnce(new Error('locked'))
      } else {
        query.mockResolvedValueOnce({ accountInfo: null })
      }
      await renderItem(mockZecAccount, {}, () => {
        getAPIProxy().zcashWalletService.getZCashAccountInfo = query
      })
      expect(queryCopyButton()).toBeNull()
      expect(
        screen.getByText(S.BRAVE_WALLET_RECEIVE_ADDRESS_UNAVAILABLE),
      ).toBeVisible()
      await clickButton(S.BRAVE_WALLET_BUTTON_RETRY)
      expect(queryCopyButton()).toBeVisible()
      expect(copyToClipboard).not.toHaveBeenCalled()
    },
  )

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
