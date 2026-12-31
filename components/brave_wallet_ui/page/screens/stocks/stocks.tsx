// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useLocation } from 'react-router'
import Alert from '@brave/nala/react/alert'
import ProgressRing from '@brave/nala/react/progressRing'

// hooks
import { useStocks } from './hooks/use_stocks'

// utils
import { getLocale } from '$web-common/locale'

// components
import { ExplorePage } from '../explore/explore_page'
import { StockDetails } from './components/stock_details/stock_details'
import { StockList } from './components/stock_list/stock_list'

/** Lists tokens that follow the price of shares, or shows one of them. */
export const Stocks = () => {
  // routing
  const { search } = useLocation()

  // hooks
  const { isLoading, stocks, usdc } = useStocks()

  // computed
  const ticker = new URLSearchParams(search).get('stock')
  const stock = stocks.find((other) => other.ticker === ticker)

  // render
  if (stock) {
    return (
      <StockDetails
        stock={stock}
        usdc={usdc}
      />
    )
  }

  return (
    <ExplorePage>
      {isLoading ? (
        <ProgressRing />
      ) : stocks.length > 0 ? (
        <StockList stocks={stocks} />
      ) : (
        <Alert type='info'>{getLocale(S.BRAVE_WALLET_STOCKS_NOT_LOADED)}</Alert>
      )}
    </ExplorePage>
  )
}
