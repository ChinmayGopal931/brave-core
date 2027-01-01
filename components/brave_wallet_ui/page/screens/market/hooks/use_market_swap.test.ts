// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import { useMarketSwap } from './use_market_swap'

// utils
import { getAPIProxy } from '../../../../common/async/bridge'
import {
  createEmptyTokenBalancesRegistry,
  setBalance,
} from '$wallet/utils/balance-utils'
import {
  setPersistedPortfolioTokenBalances, //
} from '$wallet/utils/local-storage-utils'
import { makeNetworkAsset } from '$wallet/options/asset-options'
import { makeSwapOrBridgeRoute } from '$wallet/utils/routes-utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockBitcoinAccount,
  mockEthAccount,
} from '$wallet/common/constants/mocks'
import {
  mockBasicAttentionToken,
  mockUSDCoin,
} from '$wallet/stories/mock-data/mock-asset-options'
import { coinMarketMockData } from '$wallet/stories/mock-data/mock-coin-market-data'
import {
  mockBitcoinMainnet,
  mockBNBChainNetwork,
  mockEthMainnet,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'

const eth = makeNetworkAsset(mockEthMainnet)
const bnb = makeNetworkAsset(mockBNBChainNetwork)
const btc = makeNetworkAsset(mockBitcoinMainnet)
const usdc = { ...mockUSDCoin, coingeckoId: 'usd-coin' }
const bat = {
  ...mockBasicAttentionToken,
  coingeckoId: 'basic-attention-token',
}
const batOnBnbChain = {
  ...bat,
  chainId: mockBNBChainNetwork.chainId,
  contractAddress: '0x101d82428437127bf1608f699cd651e6abf9766e',
}
const fakeBat = {
  ...bat,
  coingeckoId: 'fake-bat',
  contractAddress: '0xfa4e',
}
const oldBnb = {
  ...bat,
  coingeckoId: 'binancecoin',
  contractAddress: '0xb8c77482e45f1f44de1745f52c74426c631bdd52',
  symbol: 'BNB',
}

const renderMarketSwap = async ({
  accountInfos = [mockAccount, mockBitcoinAccount],
  isIOS = false,
}: {
  accountInfos?: BraveWallet.AccountInfo[]
  isIOS?: boolean
} = {}) => {
  const networks = [
    mockEthMainnet,
    mockBNBChainNetwork,
    mockSolanaMainnetNetwork,
    mockBitcoinMainnet,
  ]
  const store = createMockStore(
    { uiStateOverride: { isIOS } },
    {
      accountInfos,
      networks,
      blockchainTokens: [fakeBat, bat, batOnBnbChain, usdc, oldBnb],
    },
  )
  const { jsonRpcService } = getAPIProxy()
  const { allNetworks } = await jsonRpcService.getAllNetworks()
  jest.spyOn(jsonRpcService, 'getAllNetworks').mockResolvedValue({
    allNetworks: {
      ...allNetworks,
      swapChainIds: networks.map(({ chainId }) => chainId),
    },
  })
  const { result } = renderHook(
    () => useMarketSwap(),
    renderHookOptionsWithMockStore(store),
  )
  const getSwapRoute = (id: string, symbol: string) =>
    result.current.getSwapRoute({ ...coinMarketMockData[0], id, symbol })
  // Needs the networks, the tokens and the accounts.
  await waitFor(() =>
    expect(getSwapRoute('basic-attention-token', 'bat')).toBeDefined(),
  )
  return getSwapRoute
}

describe('useMarketSwap', () => {
  beforeEach(() => localStorage.clear())

  it('swaps the main coin of a network to the token with the ID', async () => {
    const getSwapRoute = await renderMarketSwap()
    expect(getSwapRoute('basic-attention-token', 'bat')).toBe(
      makeSwapOrBridgeRoute({
        fromToken: eth,
        fromAccount: mockAccount,
        toToken: bat,
      }),
    )
    expect(getSwapRoute('another-bat', 'bat')).toBeUndefined()
  })

  it('swaps to main coins', async () => {
    const getSwapRoute = await renderMarketSwap()
    expect(getSwapRoute('ethereum', 'eth')).toBe(
      makeSwapOrBridgeRoute({
        fromToken: usdc,
        fromAccount: mockAccount,
        toToken: eth,
      }),
    )
    expect(getSwapRoute('binancecoin', 'bnb')).toBe(
      makeSwapOrBridgeRoute({
        fromToken: eth,
        fromAccount: mockAccount,
        toToken: bnb,
        routeType: 'bridge',
      }),
    )
    expect(getSwapRoute('bitcoin', 'btc')).toBe(
      makeSwapOrBridgeRoute({
        fromToken: eth,
        fromAccount: mockAccount,
        toToken: btc,
        toAccountId: mockBitcoinAccount.accountId,
        routeType: 'bridge',
      }),
    )
  })

  it('pays from the account that has the most', async () => {
    const balances = createEmptyTokenBalancesRegistry()
    setBalance({
      accountId: mockEthAccount.accountId,
      balance: '1',
      chainId: eth.chainId,
      coinType: eth.coin,
      contractAddress: eth.contractAddress,
      tokenBalancesRegistry: balances,
      tokenId: eth.tokenId,
      zcashTokenType: eth.zcashTokenType,
    })
    setPersistedPortfolioTokenBalances(balances)
    const getSwapRoute = await renderMarketSwap({
      accountInfos: [mockAccount, mockEthAccount, mockBitcoinAccount],
    })
    expect(getSwapRoute('basic-attention-token', 'bat')).toBe(
      makeSwapOrBridgeRoute({
        fromToken: eth,
        fromAccount: mockEthAccount,
        toToken: bat,
      }),
    )
  })

  it("doesn't bridge on iOS", async () => {
    const getSwapRoute = await renderMarketSwap({ isIOS: true })
    expect(getSwapRoute('ethereum', 'eth')).toBeDefined()
    expect(getSwapRoute('bitcoin', 'btc')).toBeUndefined()
  })
})
