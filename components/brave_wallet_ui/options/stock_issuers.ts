// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

export interface StockIssuer {
  name: string
  product: string
  /** Tells who may buy the tokens. */
  url: string
  risk: string
  /** How to recognize the tokens in the list of the wallet. */
  coingeckoId: RegExp
  symbolSuffix: RegExp
  nameSuffix: RegExp
}

/** The companies that sell tokens of shares. */
export const STOCK_ISSUERS: StockIssuer[] = [
  {
    name: 'Backed',
    product: 'xStocks (Backed)',
    url: 'https://xstocks.fi',
    risk: S.BRAVE_WALLET_STOCKS_BACKED_RISK,
    coingeckoId: /-xstocks?$/,
    symbolSuffix: /x$/,
    nameSuffix: / xStock$/,
  },
  {
    name: 'Ondo',
    product: 'Ondo',
    url: 'https://docs.ondo.finance/ondo-stocks/eligibility',
    risk: S.BRAVE_WALLET_STOCKS_ONDO_RISK,
    coingeckoId: /-ondo-tokenized(-stocks?|-etf)?$/,
    symbolSuffix: /on$/,
    nameSuffix: / \(Ondo Tokenized( Stock| ETF)?\)$/,
  },
]
