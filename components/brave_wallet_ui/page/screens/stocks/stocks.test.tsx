// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { createMemoryHistory } from 'history'
import { Router } from 'react-router'
import { act, render } from '@testing-library/react'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import { makeStockRoute } from '$wallet/utils/routes-utils'
import { clickCheckbox, getButtons } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'

// components
import { Stocks } from './stocks'

const USDC = {
  ...mockUSDCoin,
  contractAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
}
const NVDAX = {
  ...mockUSDCoin,
  contractAddress: '0x3333333333333333333333333333333333333333',
  coingeckoId: 'nvidia-xstock',
  name: 'NVIDIA xStock',
  symbol: 'NVDAx',
}
const TSLAX = {
  ...mockUSDCoin,
  contractAddress: '0x1111111111111111111111111111111111111111',
  coingeckoId: 'tesla-xstock',
  name: 'Tesla xStock',
  symbol: 'TSLAx',
}
const TSLAON = {
  ...mockUSDCoin,
  contractAddress: '0x2222222222222222222222222222222222222222',
  coingeckoId: 'tesla-ondo-tokenized-stock',
  name: 'Tesla (Ondo Tokenized Stock)',
  symbol: 'TSLAon',
}

const PRICES: Record<string, string> = {
  [NVDAX.contractAddress]: '180.2',
  [TSLAX.contractAddress]: '412.5',
  [TSLAON.contractAddress]: '413.25',
}

const renderStocks = async (
  route: string,
  blockchainTokens = [USDC, NVDAX, TSLAX, TSLAON],
) => {
  const history = createMemoryHistory({ initialEntries: [route] })
  const store = createMockStore(
    {},
    { accountInfos: [mockAccount], blockchainTokens },
  )
  getAPIProxy().assetRatioService.getPrice = async (requests, vsCurrency) => ({
    success: true,
    values: requests.map(({ address, chainId, coin }) => ({
      address: address ?? '',
      cacheStatus: BraveWallet.Gate3CacheStatus.kHit,
      chainId,
      coin,
      percentageChange24h: '1',
      price: PRICES[address ?? ''],
      source: BraveWallet.AssetPriceSource.kCoingecko,
      vsCurrency,
    })),
  })
  const { container } = await act(async () =>
    render(
      <Router history={history}>
        <Stocks />
      </Router>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return { container, history }
}

describe('Stocks', () => {
  it('lists every share once, with its price', async () => {
    const { container } = await renderStocks(WalletRoutes.Stocks)
    expect(container.textContent?.match(/Tesla/g)).toHaveLength(1)
    expect(container).toHaveTextContent(
      `NVIDIANVDA$180.20${S.BRAVE_WALLET_STOCKS_CHANGE_24H}`,
    )
    expect(container).toHaveTextContent(
      `TeslaTSLA$412.50${S.BRAVE_WALLET_STOCKS_CHANGE_24H}`,
    )
  })

  it('says so if the wallet has no shares yet', async () => {
    const { container } = await renderStocks(WalletRoutes.Stocks, [USDC])
    expect(container).toHaveTextContent(S.BRAVE_WALLET_STOCKS_NOT_LOADED)
  })

  it('shows the price of a share and of each of its tokens', async () => {
    const { container } = await renderStocks(makeStockRoute('TSLA'))
    expect(container).toHaveTextContent('TSLA$412.50')
    expect(container).toHaveTextContent(/TSLAx.*\$412\.50.*TSLAon.*\$413\.25/)
    expect(container).not.toHaveTextContent('NVDA')
  })

  it('only sells to people who say that they are allowed to buy', async () => {
    const { container } = await renderStocks(makeStockRoute('TSLA'))
    const links = [...container.querySelectorAll('a')].map(({ href }) => href)
    expect(links).toEqual([
      'https://xstocks.fi/',
      'https://docs.ondo.finance/ondo-stocks/eligibility',
    ])

    for (const button of getButtons(S.BRAVE_WALLET_BUY)) {
      expect(button).toBeDisabled()
    }

    await clickCheckbox(S.BRAVE_WALLET_STOCKS_ALLOWED)
    for (const button of getButtons(S.BRAVE_WALLET_BUY)) {
      expect(button).toBeEnabled()
    }
  })

  it.each([
    [0, TSLAX],
    [1, TSLAON],
  ])('buys the token of row %s with USDC', async (row, token) => {
    const { history } = await renderStocks(makeStockRoute('TSLA'))
    await clickCheckbox(S.BRAVE_WALLET_STOCKS_ALLOWED)
    await act(async () => getButtons(S.BRAVE_WALLET_BUY)[row].click())
    const params = new URLSearchParams(history.location.search)
    expect(params.get('fromToken')).toBe(USDC.contractAddress)
    expect(params.get('toToken')).toBe(token.contractAddress)
    expect(params.get('fromAccountId')).toBe(mockAccount.accountId.uniqueKey)
  })
})
