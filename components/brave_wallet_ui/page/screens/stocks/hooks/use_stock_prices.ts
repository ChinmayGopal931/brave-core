// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import { useTokenPrices } from '$wallet/common/hooks/use_token_prices'

// utils
import { getTokenPriceFromRegistry } from '$wallet/utils/pricing-utils'
import type { Stock } from '$wallet/utils/stock_utils'

export const useStockPrices = (stocks: Stock[]) => {
  // hooks
  const { fiatCurrency, spotPrices } = useTokenPrices(
    React.useMemo(
      () => stocks.flatMap(({ tokens }) => tokens.map(({ token }) => token)),
      [stocks],
    ),
  )

  // methods
  const getPrice = (token: BraveWallet.BlockchainToken) =>
    spotPrices && getTokenPriceFromRegistry(spotPrices, token)

  /** Some of its tokens may have no known price. */
  const getStockPrice = ({ tokens }: Stock) =>
    tokens.map(({ token }) => getPrice(token)).find(Boolean)

  return { fiatCurrency, getPrice, getStockPrice }
}
