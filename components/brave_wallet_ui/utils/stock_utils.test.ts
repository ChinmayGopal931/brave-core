// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// utils
import { getStocks, searchStocks } from './stock_utils'

const makeToken = (
  symbol: string,
  name: string,
  coingeckoId: string,
  chainId: string = BraveWallet.MAINNET_CHAIN_ID,
) => ({ symbol, name, coingeckoId, chainId }) as BraveWallet.BlockchainToken

const TOKENS = [
  makeToken('NOKon', 'Nokia (Ondo Tokenized)', 'nokia-ondo-tokenized'),
  makeToken(
    'TSLAon',
    'Tesla (Ondo Tokenized Stock)',
    'tesla-ondo-tokenized-stock',
  ),
  makeToken('TSLAx', 'Tesla xStock', 'tesla-xstock'),
  makeToken('SPYx', 'SP500 xStock', 'sp500-xstock'),
  makeToken('GLDx', 'Gold xStock', 'gold-xstock'),
  makeToken('SPCXx', 'SpaceX xStock', 'spacex-xstocks'),
  makeToken(
    'ITOTon',
    'iShares Core S&P Total US Stock Market ETF (Ondo Tokenized ETF)',
    'ishares-core-s-p-total-us-stock-market-etf-ondo-tokenized-etf',
  ),
]

describe('stock_utils', () => {
  describe('getStocks', () => {
    it('groups the tokens of a share and lists popular ones first', () => {
      const stocks = getStocks(TOKENS)
      expect(stocks.map(({ ticker, name }) => [ticker, name])).toEqual([
        ['SPY', 'S&P 500'],
        ['TSLA', 'Tesla'],
        ['GLD', 'Gold'],
        ['ITOT', 'iShares Core S&P Total US Stock Market ETF'],
        ['NOK', 'Nokia'],
        ['SPCX', 'SpaceX'],
      ])
      expect(
        stocks[1].tokens.map(({ issuer, token }) => [
          issuer.name,
          token.symbol,
        ]),
      ).toEqual([
        ['Ondo', 'TSLAon'],
        ['Backed', 'TSLAx'],
      ])
    })

    it('ignores other tokens', () => {
      expect(
        getStocks([
          makeToken('USDC', 'USDC', 'usd-coin'),
          makeToken('ONDO', 'Ondo', 'ondo-finance'),
          makeToken(
            'OPAIPon',
            'OpenAI (Ondo Private Market Note)',
            'openai-ondo-private-market-note',
          ),
          makeToken('TSLAx', 'Tesla xStock', 'tesla-xstock', '0x38'),
        ]),
      ).toEqual([])
    })
  })

  describe('searchStocks', () => {
    it.each([
      ['', 6],
      [' tesla', 1],
      ['gl', 1],
      ['S&P', 2],
      ['py', 0],
      ['bitcoin', 0],
    ])('finds "%s" %s times', (text, count) => {
      expect(searchStocks(getStocks(TOKENS), text)).toHaveLength(count)
    })
  })
})
