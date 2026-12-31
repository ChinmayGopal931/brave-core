// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// queries
import {
  useGetCombinedTokensListQuery, //
} from '$wallet/common/slices/api.slice.extra'

// hooks
import { useTokenPrices } from '$wallet/common/hooks/use_token_prices'

// utils
import {
  getAmountAtRisk,
  mergeTokenApprovals,
  sumFiatAtRisk,
  TokenApproval,
} from '$wallet/utils/approval_utils'
import {
  findTokenByChainAndContractAddress, //
} from '$wallet/utils/asset-utils'
import { formatLocale } from '$web-common/locale'

/**
 * Returns the value of what spenders can take right now, and a label for it.
 * Returns neither if nothing is known about the value.
 */
export const useFiatAtRisk = (
  approvals: TokenApproval[],
  isComplete = true,
): { fiatAtRisk?: string; riskLabel?: string } => {
  // queries
  const { data: tokens } = useGetCombinedTokensListQuery()

  // memos
  const amounts = React.useMemo(
    () =>
      mergeTokenApprovals(approvals).map((approval) => ({
        token: findTokenByChainAndContractAddress(
          approval.tokenAddress,
          approval.chainId,
          approval.accountId.coin,
          tokens,
        ),
        value: getAmountAtRisk(approval),
      })),
    [approvals, tokens],
  )

  // hooks
  const { fiatCurrency, spotPrices } = useTokenPrices(
    React.useMemo(() => amounts.map(({ token }) => token), [amounts]),
  )

  // computed
  const { sum, isExact } = sumFiatAtRisk(amounts, spotPrices)
  const isMinimum = !isExact || !isComplete
  if (isMinimum && sum.isZero()) {
    return {}
  }

  const fiatAtRisk = sum.formatAsFiat(fiatCurrency)
  return {
    fiatAtRisk,
    riskLabel: formatLocale(
      isMinimum
        ? S.BRAVE_WALLET_APPROVALS_MINIMUM_AT_RISK
        : S.BRAVE_WALLET_APPROVALS_AMOUNT_AT_RISK,
      { $1: fiatAtRisk },
    ),
  }
}
