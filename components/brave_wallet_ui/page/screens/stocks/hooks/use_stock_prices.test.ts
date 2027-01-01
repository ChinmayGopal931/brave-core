// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { renderHook } from '@testing-library/react'

// types
import type { BraveWallet } from '$wallet/constants/types'
import type { Stock } from '$wallet/utils/stock_utils'

// options
import { STOCK_ISSUERS } from '$wallet/options/stock_issuers'

// hooks
import { useTokenPrices } from '$wallet/common/hooks/use_token_prices'
import { useStockPrices } from './use_stock_prices'

// mocks
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'

jest.mock('$wallet/common/hooks/use_token_prices')

const FIRST = { ...mockUSDCoin, contractAddress: '0x1' }
const SECOND = { ...mockUSDCoin, contractAddress: '0x2' }
const STOCK: Stock = {
  ticker: 'TSLA',
  name: 'Tesla',
  tokens: [FIRST, SECOND].map((token, index) => ({
    issuer: STOCK_ISSUERS[index],
    token,
  })),
}

const makePrice = (token: BraveWallet.BlockchainToken, price: string) =>
  ({
    coin: token.coin,
    chainId: token.chainId,
    address: token.contractAddress,
    price,
  }) as BraveWallet.AssetPrice

const renderStockPrice = (spotPrices?: BraveWallet.AssetPrice[]) => {
  jest.mocked(useTokenPrices).mockReturnValue({
    fiatCurrency: 'usd',
    spotPrices,
  })
  const { result } = renderHook(() => useStockPrices([STOCK]))
  return result.current.getStockPrice(STOCK)?.price
}

describe('useStockPrices', () => {
  it('takes the first known price of a share', () => {
    expect(renderStockPrice()).toBeUndefined()
    expect(renderStockPrice([makePrice(SECOND, '251')])).toBe('251')
    expect(
      renderStockPrice([makePrice(SECOND, '251'), makePrice(FIRST, '250')]),
    ).toBe('250')
  })
})
