// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// types
import { BraveWallet, UserAssetInfoType } from '$wallet/constants/types'

// constants
import {
  LOCAL_STORAGE_KEYS, //
} from '$wallet/common/constants/local-storage-keys'

// options
import {
  AccountsGroupByOption,
  NetworksGroupByOption,
  NoneGroupByOption,
} from '$wallet/options/group-assets-by-options'

// utils
import {
  createEmptyTokenBalancesRegistry,
  setBalance,
} from '$wallet/utils/balance-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount, mockEthAccount } from '$wallet/common/constants/mocks'
import {
  mockBasicAttentionToken,
  mockUSDCoin,
} from '$wallet/stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'

// components
import { TokenLists } from './token_list'

const GROUP_BY_OPTIONS = [
  NoneGroupByOption.id,
  AccountsGroupByOption.id,
  NetworksGroupByOption.id,
]

/** Makes the first account own 1 BAT and the second one own 2 USDC. */
const makeBalances = () => {
  const tokenBalancesRegistry = createEmptyTokenBalancesRegistry()
  for (const [account, token, balance] of [
    [mockAccount, mockBasicAttentionToken, '1'],
    [mockEthAccount, mockUSDCoin, '2'],
  ] as const) {
    setBalance({
      accountId: account.accountId,
      balance,
      chainId: mockEthMainnet.chainId,
      coinType: mockEthMainnet.coin,
      contractAddress: token.contractAddress,
      tokenId: '',
      tokenBalancesRegistry,
      zcashTokenType: BraveWallet.ZCashTokenType.kNone,
    })
  }
  return tokenBalancesRegistry
}

const ownedAssets: UserAssetInfoType[] = [
  { asset: mockBasicAttentionToken, assetBalance: '1' },
  { asset: mockUSDCoin, assetBalance: '2' },
]

const renderTokenLists = async ({
  groupBy = NoneGroupByOption.id,
  isDiscoveringAssets = false,
  ...props
}: Partial<React.ComponentProps<typeof TokenLists>> & {
  groupBy?: string
  isDiscoveringAssets?: boolean
}) => {
  window.localStorage.setItem(
    LOCAL_STORAGE_KEYS.GROUP_PORTFOLIO_ASSETS_BY,
    groupBy,
  )
  const store = createMockStore({
    walletStateOverride: { assetAutoDiscoveryCompleted: !isDiscoveringAssets },
  })
  await act(async () =>
    render(
      <MemoryRouter>
        <TokenLists
          userAssetList={[]}
          accounts={[mockAccount, mockEthAccount]}
          networks={[mockEthMainnet]}
          tokenBalancesRegistry={createEmptyTokenBalancesRegistry()}
          spotPrices={[]}
          estimatedItemSize={58}
          renderToken={({ item: { asset, assetBalance }, account }) => (
            <p key={asset.symbol}>
              {[account?.name, assetBalance, asset.symbol].join(' ')}
            </p>
          )}
          {...props}
        />
      </MemoryRouter>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
}

describe('TokenLists', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  describe.each(GROUP_BY_OPTIONS)('grouped by %s', (groupBy) => {
    it('tells if the user owns nothing', async () => {
      await renderTokenLists({ groupBy })
      expect(screen.getByText(S.BRAVE_WALLET_NO_AVAILABLE_ASSETS)).toBeVisible()
    })

    it.each([
      ['the balances', { tokenBalancesRegistry: null }],
      ['new assets', { isDiscoveringAssets: true }],
    ])('waits for %s first', async (_, props) => {
      await renderTokenLists({ groupBy, ...props })
      expect(screen.queryByText(S.BRAVE_WALLET_NO_AVAILABLE_ASSETS)).toBeNull()
    })

    it('tells if all assets are hidden', async () => {
      await renderTokenLists({
        groupBy,
        hideSmallBalances: true,
        tokenBalancesRegistry: makeBalances(),
        userAssetList: ownedAssets,
      })
      expect(screen.getByText(S.BRAVE_WALLET_NO_AVAILABLE_ASSETS)).toBeVisible()
    })
  })

  it('lists an asset only for the accounts that own it', async () => {
    await renderTokenLists({
      groupBy: AccountsGroupByOption.id,
      tokenBalancesRegistry: makeBalances(),
      userAssetList: ownedAssets,
    })
    expect(
      screen
        .getAllByText(/(BAT|USDC)$/)
        .map(({ textContent }) => textContent)
        .sort(),
    ).toEqual(
      [`${mockAccount.name} 1 BAT`, `${mockEthAccount.name} 2 USDC`].sort(),
    )
  })
})
