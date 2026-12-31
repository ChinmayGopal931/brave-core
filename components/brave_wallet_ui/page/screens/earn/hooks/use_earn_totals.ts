// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import type { EarnOption } from '$wallet/options/earn_options'

// hooks
import { useEarnFiat, useEarnRates } from '$wallet/common/hooks/use_earn'

// utils
import Amount from '$wallet/utils/amount'
import { EarnBalance, getEarningAmount } from '$wallet/utils/earn_balance_utils'

/** What an account has put into an option. */
export interface EarnPosition {
  balance: EarnBalance
  option: EarnOption
}

/**
 * Adds up positions in the currency of the user. A total is undefined if a
 * price or a rate is missing.
 */
export const useEarnTotals = (positions: EarnPosition[]) => {
  // hooks
  const rates = useEarnRates()
  const { fiatCurrency, getFiat } = useEarnFiat()

  // methods
  const addUp = (getValue: (position: EarnPosition) => Amount | undefined) =>
    positions
      .reduce<Amount | undefined>((sum, position) => {
        const value = getValue(position)
        return value && sum?.plus(value)
      }, Amount.zero())
      ?.formatAsFiat(fiatCurrency)

  return {
    total: addUp(({ balance, option }) =>
      getFiat(option.id, getEarningAmount(balance, ['earning', 'stopping'])),
    ),
    totalPerYear: addUp(({ balance, option }) => {
      const earning = getEarningAmount(balance, ['earning'])
      if (earning === '0') {
        return Amount.zero()
      }
      const perYear = rates[option.id]?.perYear
      return perYear === undefined
        ? undefined
        : getFiat(option.id, earning)?.times(perYear)
    }),
  }
}
