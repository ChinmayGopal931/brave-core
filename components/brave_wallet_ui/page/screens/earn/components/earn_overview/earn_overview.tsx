// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'

// hooks
import {
  useEarnBalances,
  useEarnFiat,
  useIsEarnTransactionPending,
} from '$wallet/common/hooks/use_earn'

// options
import { EARN_OPTIONS } from '$wallet/options/earn_options'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'
import { formatCoins, getEarnPlaceName } from '$wallet/utils/earn_utils'

// components
import { ExplorePage } from '$wallet/page/screens/explore/explore_page'
import { Section } from '$wallet/page/screens/shared-screen-components/section/section'
import { EarningCard } from '../earning_card/earning_card'
import { EarnRules } from '../earn_rules/earn_rules'
import { OptionRow } from '../option_row/option_row'
import { PositionList } from '../position_list/position_list'

// styles
import { Text } from '$wallet/components/shared/style'
import { List } from '$wallet/page/screens/shared-screen-components/list/list.style'

/** Shows what the user earns, and every way to earn. */
export const EarnOverview = () => {
  // hooks
  const { balances, isIncomplete } = useEarnBalances()
  const { getFiat } = useEarnFiat()
  const isPending = useIsEarnTransactionPending()

  // computed
  const positions = EARN_OPTIONS.flatMap((option) =>
    balances
      .filter(
        ({ deposited, optionId }) =>
          optionId === option.id && deposited !== '0',
      )
      .map((balance) => ({ balance, option })),
  )
  const options = EARN_OPTIONS.map((option) => {
    const available = balances
      .filter(({ optionId }) => optionId === option.id)
      .reduce((sum, balance) => sum + BigInt(balance.available), BigInt(0))
      .toString()
    const fiat = getFiat(option.id, available) ?? Amount.zero()
    return { available, fiat, option }
  }).sort((a, b) => b.fiat.minus(a.fiat).toNumber())

  // render
  return (
    <ExplorePage>
      {(positions.length > 0 || isPending) && (
        <EarningCard
          positions={positions}
          isPending={isPending}
        />
      )}
      {positions.length > 0 && (
        <Section>
          <PositionList positions={positions} />
        </Section>
      )}
      {isIncomplete && (
        <Section>
          <Alert type='warning'>
            {getLocale(S.BRAVE_WALLET_EARN_BALANCES_INCOMPLETE)}
          </Alert>
        </Section>
      )}

      <Section title={getLocale(S.BRAVE_WALLET_EARN_OPTIONS_TITLE)}>
        <List>
          {options.map(({ available, option }) => (
            <OptionRow
              key={option.id}
              option={option}
              title={option.name}
              description={[
                getEarnPlaceName(option),
                available !== '0'
                  && formatLocale(S.BRAVE_WALLET_EARN_YOU_HAVE_AMOUNT, {
                    $1: formatCoins(available, option),
                  }),
              ]}
            />
          ))}
        </List>
        <Text
          variant='small.regular'
          textColor='tertiary'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_EARN_RATES_NOTE)}
        </Text>
      </Section>

      <EarnRules />
    </ExplorePage>
  )
}
