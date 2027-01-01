// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// utils
import { filterCoinMarkets } from './coin-market-utils'

// mocks
import { mockMeldCryptoCurrencies } from '../common/constants/mocks'
import {
  coinMarketMockData, //
} from '../stories/mock-data/mock-coin-market-data'

const [buyable, swappable] = coinMarketMockData

describe('filterCoinMarkets', () => {
  const filterCoins = (filter: 'all' | 'tradable') =>
    filterCoinMarkets(
      coinMarketMockData,
      [{ ...mockMeldCryptoCurrencies[0], symbol: buyable.symbol }],
      [swappable.id],
      filter,
    )

  it('knows the coins that the user can buy or swap', () => {
    expect(filterCoins('all')).toEqual(coinMarketMockData)
    expect(filterCoins('tradable')).toEqual([buyable, swappable])
  })
})
