// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'

// types
import type { EarnBalance } from '$wallet/utils/earn_balance_utils'

// queries
import {
  useAccountsQuery,
  useGetCombinedTokensListQuery,
} from '$wallet/common/slices/api.slice.extra'

// hooks
import { useEarnTokens } from '$wallet/common/hooks/use_earn'

// options
import { EARN_PLACES, EarnOption } from '$wallet/options/earn_options'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { findAccountByUniqueKey } from '$wallet/utils/account-utils'
import Amount from '$wallet/utils/amount'
import {
  findTokenByChainAndContractAddress, //
} from '$wallet/utils/asset-utils'
import { makeSwapOrBridgeRoute, openTab } from '$wallet/utils/routes-utils'

// components
import {
  ListTexts, //
} from '$wallet/page/screens/shared-screen-components/list/list_texts'

// styles
import {
  Form,
  InlineButton,
} from '$wallet/page/screens/shared-screen-components/form/form.style'
import {
  List,
  ListRow,
} from '$wallet/page/screens/shared-screen-components/list/list.style'

const REQUEST_URL = 'https://stake.lido.fi/withdrawals/request'

interface Props {
  option: EarnOption
  balances: EarnBalance[]
}

/** Lido makes people wait, but its token can be swapped right away. */
export const LidoExit = ({ balances, option }: Props) => {
  // routing
  const history = useHistory()

  // hooks
  const { data: tokens } = useGetCombinedTokensListQuery()
  const { accounts } = useAccountsQuery()
  const ether = useEarnTokens()[option.id]

  // computed
  const { name } = EARN_PLACES[option.placeId]
  const receipt = findTokenByChainAndContractAddress(
    option.receipt?.address ?? '',
    option.chainId,
    option.coin,
    tokens,
  )
  const [largestDeposit] = [...balances].sort((a, b) =>
    new Amount(b.deposited).minus(a.deposited).toNumber(),
  )

  // methods
  const onSwap = () => {
    if (receipt) {
      history.push(
        makeSwapOrBridgeRoute({
          fromToken: receipt,
          fromAccount: findAccountByUniqueKey(
            accounts,
            largestDeposit?.accountId.uniqueKey,
          ),
          toToken: ether,
        }),
      )
    }
  }

  // render
  return (
    <Form>
      <List>
        <ListRow>
          <ListTexts
            title={formatLocale(S.BRAVE_WALLET_EARN_SWAP_BACK, {
              $1: option.receipt?.symbol ?? '',
              $2: option.symbol,
            })}
            text={getLocale(S.BRAVE_WALLET_EARN_SWAP_BACK_DESCRIPTION)}
          />
          <InlineButton
            size='small'
            isDisabled={!receipt}
            onClick={onSwap}
          >
            {getLocale(S.BRAVE_WALLET_SWAP)}
          </InlineButton>
        </ListRow>
        <ListRow>
          <ListTexts
            title={formatLocale(S.BRAVE_WALLET_EARN_FULL_AMOUNT, { $1: name })}
            text={getLocale(S.BRAVE_WALLET_EARN_FULL_AMOUNT_DESCRIPTION)}
          />
          <InlineButton
            kind='outline'
            size='small'
            onClick={() => openTab(REQUEST_URL)}
          >
            {formatLocale(S.BRAVE_WALLET_EARN_OPEN_PLACE, { $1: name })}
          </InlineButton>
        </ListRow>
      </List>
    </Form>
  )
}
