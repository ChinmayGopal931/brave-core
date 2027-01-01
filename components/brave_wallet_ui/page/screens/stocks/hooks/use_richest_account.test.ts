// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import type { BraveWallet } from '$wallet/constants/types'

// hooks
import { useRichestAccount } from './use_richest_account'

// utils
import {
  createEmptyTokenBalancesRegistry,
  setBalance,
} from '$wallet/utils/balance-utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockEthAccount,
  mockSolanaAccount,
} from '$wallet/common/constants/mocks'
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'

const renderRichestAccount = async (
  balances: Array<[BraveWallet.AccountInfo, string]>,
) => {
  const tokenBalanceRegistry = createEmptyTokenBalancesRegistry()
  for (const [{ accountId }, balance] of balances) {
    setBalance({
      accountId,
      balance,
      chainId: mockUSDCoin.chainId,
      coinType: mockUSDCoin.coin,
      contractAddress: mockUSDCoin.contractAddress,
      tokenBalancesRegistry: tokenBalanceRegistry,
      tokenId: '',
      zcashTokenType: mockUSDCoin.zcashTokenType,
    })
  }
  const store = createMockStore(
    { walletStateOverride: { isWalletCreated: true } },
    {
      accountInfos: [mockSolanaAccount, mockAccount, mockEthAccount],
      tokenBalanceRegistry,
      userAssets: [mockUSDCoin],
    },
  )
  const { result } = await act(async () =>
    renderHook(
      () => useRichestAccount(mockUSDCoin),
      renderHookOptionsWithMockStore(store),
    ),
  )
  return result.current
}

describe('useRichestAccount', () => {
  it('finds the account with the largest balance', async () => {
    expect(
      await renderRichestAccount([
        [mockAccount, '5000000'],
        [mockEthAccount, '20000000'],
      ]),
    ).toEqual(mockEthAccount)
  })

  it('finds an account that can have the token if all are empty', async () => {
    expect(
      await renderRichestAccount([
        [mockAccount, '0'],
        [mockEthAccount, '0'],
      ]),
    ).toEqual(mockAccount)
  })
})
