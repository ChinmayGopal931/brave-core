// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import type { BraveWallet } from '$wallet/constants/types'
import type { EarnOption } from '$wallet/options/earn_options'
import type { EarnBalance, SolanaStake } from '$wallet/utils/earn_balance_utils'
import type { SolanaStaking } from '$wallet/utils/earn_rate_utils'

// hooks
import { useAddEarnTransactions } from '../../hooks/use_add_earn_transactions'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { getAddressLabel } from '$wallet/utils/account-utils'
import { formatDuration } from '$wallet/utils/datetime-utils'
import { formatCoins } from '$wallet/utils/earn_utils'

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

const getStateText = (
  { state, validatorAddress }: SolanaStake,
  staking?: SolanaStaking,
) => {
  const time = staking && formatDuration(staking.secondsUntilNextEpoch)
  switch (state) {
    case 'starting':
      return time
        ? formatLocale(S.BRAVE_WALLET_EARN_STAKE_STARTS_IN, { $1: time })
        : getLocale(S.BRAVE_WALLET_EARN_STAKE_STARTS)
    case 'earning':
      return formatLocale(S.BRAVE_WALLET_EARN_STAKE_EARNS, {
        $1: getAddressLabel(validatorAddress),
      })
    case 'stopping':
      return time
        ? formatLocale(S.BRAVE_WALLET_EARN_STAKE_STOPS_IN, { $1: time })
        : getLocale(S.BRAVE_WALLET_EARN_STAKE_STOPS)
    case 'stopped':
      return getLocale(S.BRAVE_WALLET_EARN_STAKE_STOPPED)
  }
}

interface StakeRowProps {
  accountId: BraveWallet.AccountId
  option: EarnOption
  stake: SolanaStake
  staking?: SolanaStaking
  isPending: boolean
}

const StakeRow = (props: StakeRowProps) => {
  const { accountId, isPending, option, stake, staking } = props

  // hooks
  const { add, isError, isLoading } = useAddEarnTransactions()

  // computed
  const isStopped = stake.state === 'stopped'

  // render
  return (
    <ListRow>
      <ListTexts
        title={formatCoins(stake.lamports, option)}
        text={
          isError
            ? getLocale(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR)
            : getStateText(stake, staking)
        }
        isError={isError}
      />
      {stake.state !== 'stopping' && (
        <InlineButton
          kind={isStopped ? 'filled' : 'outline'}
          size='small'
          isLoading={isLoading}
          isDisabled={isPending}
          onClick={() =>
            add({
              type: isStopped ? 'withdraw' : 'stop',
              optionId: option.id,
              accountId,
              stake,
            })
          }
        >
          {getLocale(
            isStopped ? S.BRAVE_WALLET_EARN_TAKE_OUT : S.BRAVE_WALLET_EARN_STOP,
          )}
        </InlineButton>
      )}
    </ListRow>
  )
}

interface Props {
  option: EarnOption
  balances: EarnBalance[]
  staking?: SolanaStaking
  /** Tells if the network still has to confirm another change. */
  pendingAccounts: ReadonlySet<string>
}

/** Shows the stakes of all accounts, and lets the user stop them. */
export const StakeList = ({
  balances,
  pendingAccounts,
  option,
  staking,
}: Props) => (
  <Form>
    <List>
      {balances.flatMap(({ accountId, stakes }) =>
        stakes.map((stake) => (
          <StakeRow
            key={stake.address}
            accountId={accountId}
            option={option}
            stake={stake}
            staking={staking}
            isPending={pendingAccounts.has(accountId.uniqueKey)}
          />
        )),
      )}
    </List>
  </Form>
)
