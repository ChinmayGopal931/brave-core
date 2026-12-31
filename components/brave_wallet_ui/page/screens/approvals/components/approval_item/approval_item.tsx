// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// queries
import { useAccountQuery } from '$wallet/common/slices/api.slice.extra'
import { useGetNetworkQuery } from '$wallet/common/slices/api.slice'

// hooks
import { useApprovalToken } from '../../hooks/use_approval_token'
import { useFiatAtRisk } from '../../hooks/use_fiat_at_risk'

// utils
import Amount from '$wallet/utils/amount'
import {
  formatTokenAmount,
  getAmountAtRisk,
  isUnlimitedAllowance,
  TokenApproval,
  TokenApprovalGroupBy,
} from '$wallet/utils/approval_utils'
import { reduceAddress } from '$wallet/utils/reduce-address'
import { formatLocale, getLocale } from '$web-common/locale'

// components
import { TokenIcon } from '$wallet/components/shared/token_icon/token_icon'
import { ContractLink } from '../contract_link/contract_link'
import { SpenderIcon } from '../spender_icon/spender_icon'

// styles
import { Column, Text } from '$wallet/components/shared/style'
import {
  InlineButton, //
} from '$wallet/page/screens/shared-screen-components/form/form.style'
import { ListRow } from '$wallet/page/screens/shared-screen-components/list/list.style'

interface Props {
  approval: TokenApproval
  groupBy: TokenApprovalGroupBy
  isDisabled: boolean
  onRevoke: (approvals: TokenApproval[]) => void
}

/** Shows the part of an approval that the header of its group doesn't show. */
export const ApprovalItem = (props: Props) => {
  const { approval, groupBy, isDisabled, onRevoke } = props
  const { accountId, chainId, spenderAddress } = approval

  // hooks
  const token = useApprovalToken(approval)
  const { data: network } = useGetNetworkQuery({
    chainId,
    coin: accountId.coin,
  })
  const { account } = useAccountQuery(accountId)
  const { fiatAtRisk } = useFiatAtRisk(
    React.useMemo(() => [approval], [approval]),
  )

  // computed
  const decimals = token?.decimals ?? approval.solanaDelegate?.decimals
  const symbol = token?.symbol || reduceAddress(approval.tokenAddress)

  const getRiskLabel = () => {
    const amountAtRisk = getAmountAtRisk(approval)
    if (!amountAtRisk) {
      return getLocale(S.BRAVE_WALLET_APPROVALS_BALANCE_UNKNOWN)
    }
    if (new Amount(amountAtRisk).isZero()) {
      return getLocale(S.BRAVE_WALLET_APPROVALS_NOTHING_AT_RISK)
    }
    const tokensAtRisk = formatTokenAmount(amountAtRisk, decimals, symbol)
    return fiatAtRisk
      ? formatLocale(S.BRAVE_WALLET_APPROVALS_TOKENS_AT_RISK, {
          $1: tokensAtRisk,
          $2: fiatAtRisk,
        })
      : formatLocale(S.BRAVE_WALLET_APPROVALS_AMOUNT_AT_RISK, {
          $1: tokensAtRisk,
        })
  }

  // render
  return (
    <ListRow>
      {groupBy === 'spenderAddress' ? (
        <TokenIcon
          token={token}
          network={network}
        />
      ) : (
        <SpenderIcon network={network} />
      )}
      <Column
        alignItems='flex-start'
        flex={1}
        gap='2px'
      >
        {groupBy === 'tokenAddress' && (
          <ContractLink
            address={spenderAddress}
            chainId={chainId}
            coin={accountId.coin}
          />
        )}
        <Text
          variant={
            groupBy === 'tokenAddress' ? 'small.regular' : 'default.semibold'
          }
          textColor='primary'
          textAlign='left'
        >
          {isUnlimitedAllowance(approval)
            ? formatLocale(S.BRAVE_WALLET_APPROVALS_UNLIMITED, { $1: symbol })
            : formatTokenAmount(approval.allowance, decimals, symbol)}
        </Text>
        <Text
          variant='small.regular'
          textColor='tertiary'
          textAlign='left'
        >
          {[account?.name, getRiskLabel()].filter(Boolean).join(' \u00b7 ')}
        </Text>
      </Column>
      <InlineButton
        kind='outline'
        size='small'
        isDisabled={isDisabled}
        onClick={() => onRevoke([approval])}
      >
        {getLocale(S.BRAVE_WALLET_APPROVALS_REVOKE)}
      </InlineButton>
    </ListRow>
  )
}
