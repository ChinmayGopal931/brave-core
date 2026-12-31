// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// hooks
import { EarnPosition, useEarnTotals } from '../../hooks/use_earn_totals'

// utils
import { formatLocale, getLocale } from '$web-common/locale'

// components
import { PendingNote } from '../pending_note/pending_note'

// styles
import { Text } from '$wallet/components/shared/style'
import {
  BalanceCard, //
} from '$wallet/page/screens/shared-screen-components/balance_card/balance_card.style'

interface Props {
  positions: EarnPosition[]
  isPending: boolean
}

/** Shows how much earns now, and about how much that brings in a year. */
export const EarningCard = ({ isPending, positions }: Props) => {
  // hooks
  const { total, totalPerYear } = useEarnTotals(positions)

  // render
  return (
    <BalanceCard>
      <Text
        variant='default.semibold'
        textColor='secondary'
      >
        {getLocale(S.BRAVE_WALLET_EARN_EARNING_NOW)}
      </Text>
      <Text
        variant='heading.h1'
        textColor='primary'
      >
        {total ?? '\u2013'}
      </Text>
      {totalPerYear && (
        <Text
          variant='default.regular'
          textColor='secondary'
          textAlign='left'
        >
          {formatLocale(S.BRAVE_WALLET_EARN_YEARLY_ESTIMATE, {
            $1: totalPerYear,
          })}
        </Text>
      )}
      {isPending && <PendingNote />}
    </BalanceCard>
  )
}
