// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import type { EarnOption } from '$wallet/options/earn_options'
import type { EarnRate } from '$wallet/utils/earn_rate_utils'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'
import { formatDuration } from '$wallet/utils/datetime-utils'

// components
import {
  FactList, //
} from '$wallet/page/screens/shared-screen-components/fact_list/fact_list'

interface Props {
  option: EarnOption
  rate?: EarnRate
}

const getTexts = ({ option, rate }: Props) => {
  const { decimals, paysBackAs, placeId, symbol } = option
  switch (placeId) {
    case 'aave':
      return {
        payer: formatLocale(S.BRAVE_WALLET_EARN_AAVE_PAYER, { $1: symbol }),
        exit: getLocale(S.BRAVE_WALLET_EARN_AAVE_EXIT),
        exitToday:
          rate?.cash
          && formatLocale(S.BRAVE_WALLET_EARN_AAVE_CASH, {
            $1: new Amount(rate.cash)
              .divideByDecimals(decimals)
              .compactAsAsset(6, symbol),
          }),
        risk: formatLocale(S.BRAVE_WALLET_EARN_AAVE_RISK, { $1: symbol }),
      }
    case 'lido':
      return {
        payer: getLocale(S.BRAVE_WALLET_EARN_LIDO_PAYER),
        exit: getLocale(S.BRAVE_WALLET_EARN_LIDO_EXIT),
        exitToday:
          rate?.waitingSeconds
          && formatLocale(S.BRAVE_WALLET_EARN_LIDO_QUEUE, {
            $1: formatDuration(rate.waitingSeconds),
          }),
        risk: getLocale(S.BRAVE_WALLET_EARN_LIDO_RISK),
      }
    case 'sky':
      return {
        payer: getLocale(S.BRAVE_WALLET_EARN_SKY_PAYER),
        exit: getLocale(
          paysBackAs
            ? S.BRAVE_WALLET_EARN_SKY_EXIT_FOR_DAI
            : S.BRAVE_WALLET_EARN_SKY_EXIT,
        ),
        risk: getLocale(S.BRAVE_WALLET_EARN_SKY_RISK),
      }
    case 'solana':
      return {
        payer: getLocale(S.BRAVE_WALLET_EARN_SOLANA_PAYER),
        exit: getLocale(S.BRAVE_WALLET_EARN_SOLANA_EXIT),
        exitToday:
          rate?.staking
          && formatLocale(S.BRAVE_WALLET_EARN_SOLANA_NEXT_ROUND, {
            $1: formatDuration(rate.staking.secondsUntilNextEpoch),
          }),
        risk: getLocale(S.BRAVE_WALLET_EARN_SOLANA_RISK),
      }
  }
}

/** Says who pays, how the coins come back and what can go wrong. */
export const EarnFacts = (props: Props) => {
  const { exit, exitToday, payer, risk } = getTexts(props)

  return (
    <FactList
      facts={[
        {
          icon: 'hand-coins',
          title: getLocale(S.BRAVE_WALLET_EARN_WHO_PAYS),
          texts: [payer],
        },
        {
          icon: 'clock',
          title: getLocale(S.BRAVE_WALLET_EARN_GETTING_IT_BACK),
          texts: exitToday ? [exit, exitToday] : [exit],
        },
        {
          icon: 'warning-triangle-outline',
          title: getLocale(S.BRAVE_WALLET_EARN_RISKS),
          texts: [risk],
        },
      ]}
    />
  )
}
