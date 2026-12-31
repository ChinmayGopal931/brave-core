// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// queries
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'

// hooks
import type { EarnPosition } from '../../hooks/use_earn_totals'
import { useEarnedAmount } from '../../hooks/use_earned_amount'

// utils
import { formatLocale } from '$web-common/locale'
import { findAccountByUniqueKey } from '$wallet/utils/account-utils'
import { formatCoins, getEarnPlaceName } from '$wallet/utils/earn_utils'

// components
import { OptionRow } from '../option_row/option_row'

// styles
import { List } from '$wallet/page/screens/shared-screen-components/list/list.style'

const PositionRow = ({ balance, option }: EarnPosition) => {
  // hooks
  const { accounts } = useAccountsQuery()
  const earned = useEarnedAmount(option, balance)

  // render
  return (
    <OptionRow
      option={option}
      accountKey={balance.accountId.uniqueKey}
      title={formatCoins(balance.deposited, option)}
      description={[
        getEarnPlaceName(option),
        findAccountByUniqueKey(accounts, balance.accountId.uniqueKey)?.name,
        earned
          && formatLocale(S.BRAVE_WALLET_EARN_EARNED_AMOUNT, {
            $1: formatCoins(earned, option),
          }),
      ]}
    />
  )
}

interface Props {
  positions: EarnPosition[]
}

/** Shows what the accounts of the user have put in. */
export const PositionList = ({ positions }: Props) => (
  <List>
    {positions.map(({ balance, option }) => (
      <PositionRow
        key={`${option.id} ${balance.accountId.uniqueKey}`}
        balance={balance}
        option={option}
      />
    ))}
  </List>
)
