// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { formatLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'

// styles
import { Text } from '$wallet/components/shared/style'
import { RateColumn } from '$wallet/page/screens/explore/explore.style'

interface Props {
  fiatCurrency?: string
  price?: BraveWallet.AssetPrice
}

/** Shows a price and how much it changed in a day. */
export const StockPrice = ({ fiatCurrency, price }: Props) => {
  // computed
  // Empty if the price service doesn't know it.
  const change = price?.percentageChange24h
    ? Number(price.percentageChange24h)
    : undefined

  // render
  return (
    <RateColumn>
      <Text
        variant='default.semibold'
        textColor='primary'
      >
        {price ? new Amount(price.price).formatAsFiat(fiatCurrency) : '\u2013'}
      </Text>
      {change !== undefined && (
        <Text
          variant='small.regular'
          textColor={change < 0 ? 'error' : 'success'}
        >
          {formatLocale(S.BRAVE_WALLET_STOCKS_CHANGE_24H, {
            $1: `${change < 0 ? '\u2212' : '+'}${Math.abs(change).toFixed(2)}%`,
          })}
        </Text>
      )}
    </RateColumn>
  )
}
