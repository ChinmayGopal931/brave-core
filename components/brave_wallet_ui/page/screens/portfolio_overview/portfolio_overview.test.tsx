// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { render, screen, waitFor } from '@testing-library/react'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import {
  createEmptyTokenBalancesRegistry,
  setBalance,
} from '$wallet/utils/balance-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// constants
import {
  LOCAL_STORAGE_KEYS, //
} from '$wallet/common/constants/local-storage-keys'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'
import { mockSepolia } from '$wallet/stories/mock-data/mock-networks'

// components
import { PortfolioOverview } from './portfolio_overview'

jest.mock('$wallet/page/components/banners/banners', () => ({
  Banners: () => null,
}))

const testCoin = { ...mockUSDCoin, chainId: mockSepolia.chainId }

const renderPortfolioOverview = (balance: string) => {
  // Test networks are hidden by default.
  localStorage.setItem(
    LOCAL_STORAGE_KEYS.FILTERED_OUT_PORTFOLIO_NETWORK_KEYS,
    '[]',
  )
  const tokenBalanceRegistry = createEmptyTokenBalancesRegistry()
  setBalance({
    accountId: mockAccount.accountId,
    balance,
    chainId: testCoin.chainId,
    coinType: testCoin.coin,
    contractAddress: testCoin.contractAddress,
    tokenBalancesRegistry: tokenBalanceRegistry,
    tokenId: '',
    zcashTokenType: BraveWallet.ZCashTokenType.kNone,
  })
  const store = createMockStore(
    {
      walletStateOverride: {
        hasInitialized: true,
        isWalletCreated: true,
        isWalletLocked: false,
      },
    },
    {
      accountInfos: [mockAccount],
      isWalletCreated: true,
      networks: [mockSepolia],
      tokenBalanceRegistry,
      userAssets: [testCoin],
    },
  )
  jest
    .spyOn(getAPIProxy().assetRatioService, 'getPrice')
    .mockResolvedValue({ success: true, values: [] })
  render(
    <MemoryRouter initialEntries={[WalletRoutes.PortfolioAssets]}>
      <PortfolioOverview />
    </MemoryRouter>,
    renderComponentOptionsWithMockStore(store),
  )
}

describe('PortfolioOverview', () => {
  it('shows the actions for coins without a price', async () => {
    renderPortfolioOverview('60000000')
    // The balance and the coin.
    await waitFor(() => expect(screen.getAllByText('$0.00')).toHaveLength(2))
    expect(screen.getByText(S.BRAVE_WALLET_BUTTON_MORE)).toBeInTheDocument()
    expect(
      screen.queryByText(S.BRAVE_WALLET_LETS_GET_STARTED),
    ).not.toBeInTheDocument()
  })

  it('tells how to get started without coins', async () => {
    renderPortfolioOverview('0')
    expect(
      await screen.findByText(S.BRAVE_WALLET_LETS_GET_STARTED),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(S.BRAVE_WALLET_BUTTON_MORE),
    ).not.toBeInTheDocument()
  })
})
