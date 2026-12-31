// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// options
import { STOCK_ISSUERS, StockIssuer } from '../options/stock_issuers'

export interface StockToken {
  issuer: StockIssuer
  token: BraveWallet.BlockchainToken
}

export interface Stock {
  /** The symbol of the share at its stock exchange. */
  ticker: string
  name: string
  tokens: StockToken[]
}

const POPULAR_STOCKS: Record<string, string> = {
  SPY: 'S&P 500',
  QQQ: 'Nasdaq 100',
  NVDA: 'NVIDIA',
  TSLA: 'Tesla',
  AAPL: 'Apple',
  GOOGL: 'Alphabet (Google)',
  MSFT: 'Microsoft',
  AMZN: 'Amazon',
  META: 'Meta',
  COIN: 'Coinbase',
  CRCL: 'Circle',
  MSTR: 'Strategy (MicroStrategy)',
}

/**
 * Finds the shares and funds among tokens on Ethereum. Only pass tokens from
 * the list of the wallet, because anybody can create one with such a name.
 */
export const getStocks = (tokens: BraveWallet.BlockchainToken[]): Stock[] => {
  const stocks = new Map<string, Stock>()
  for (const token of tokens) {
    const issuer = STOCK_ISSUERS.find(({ coingeckoId }) =>
      coingeckoId.test(token.coingeckoId),
    )
    if (!issuer || token.chainId !== BraveWallet.MAINNET_CHAIN_ID) {
      continue
    }
    const ticker = token.symbol.replace(issuer.symbolSuffix, '')
    const stock = stocks.get(ticker) ?? {
      ticker,
      name: POPULAR_STOCKS[ticker] ?? token.name.replace(issuer.nameSuffix, ''),
      tokens: [],
    }
    stock.tokens.push({ issuer, token })
    stocks.set(ticker, stock)
  }

  const popularTickers = Object.keys(POPULAR_STOCKS)
  const getRank = ({ ticker }: Stock) =>
    popularTickers.includes(ticker)
      ? popularTickers.indexOf(ticker)
      : popularTickers.length
  return [...stocks.values()].sort(
    (a, b) => getRank(a) - getRank(b) || a.name.localeCompare(b.name),
  )
}

export const searchStocks = (stocks: Stock[], text: string): Stock[] => {
  const searchText = text.trim().toLowerCase()
  return stocks.filter(
    ({ name, ticker }) =>
      name.toLowerCase().includes(searchText)
      || ticker.toLowerCase().startsWith(searchText),
  )
}
