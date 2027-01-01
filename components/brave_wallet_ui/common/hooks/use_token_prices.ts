// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// queries
import {
  useGetDefaultFiatCurrencyQuery,
  useGetTokenSpotPricesQuery,
} from '../slices/api.slice'
import { querySubscriptionOptions60s } from '../slices/constants'

// utils
import { getPriceRequestsForTokens } from '$wallet/utils/pricing-utils'

/** Gets the prices of tokens in the currency of the user. */
export const useTokenPrices = (
  tokens: Array<BraveWallet.BlockchainToken | undefined>,
) => {
  const { data: fiatCurrency } = useGetDefaultFiatCurrencyQuery()
  const requests = React.useMemo(
    () => getPriceRequestsForTokens(tokens),
    [tokens],
  )
  const { data: spotPrices } = useGetTokenSpotPricesQuery(
    requests.length && fiatCurrency
      ? { requests, vsCurrency: fiatCurrency }
      : skipToken,
    querySubscriptionOptions60s,
  )
  return { fiatCurrency, spotPrices }
}
