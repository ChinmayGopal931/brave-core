// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'

// queries
import {
  useGetNetworkQuery,
  useGetTokenApprovalsQuery,
  useGetVisibleNetworksQuery,
  useRevokeTokenApprovalsMutation,
} from '$wallet/common/slices/api.slice'

// hooks
import { useApprovalToken } from '../../hooks/use_approval_token'
import { useFiatAtRisk } from '../../hooks/use_fiat_at_risk'

// utils
import {
  getTokenApprovalKey,
  groupTokenApprovals,
  isUnsearchedNetwork,
  TokenApproval,
  TokenApprovalGroupBy,
} from '$wallet/utils/approval_utils'
import { reduceAddress } from '$wallet/utils/reduce-address'
import { formatLocale, getLocale } from '$web-common/locale'

// components
import { TokenIcon } from '$wallet/components/shared/token_icon/token_icon'
import { ApprovalItem } from '../approval_item/approval_item'
import { ContractLink } from '../contract_link/contract_link'
import { SearchStatus } from '../search_status/search_status'
import { SpenderIcon } from '../spender_icon/spender_icon'

// styles
import { Column, Text } from '$wallet/components/shared/style'
import {
  InlineButton, //
} from '$wallet/page/screens/shared-screen-components/form/form.style'
import { List } from '$wallet/page/screens/shared-screen-components/list/list.style'
import { GroupHeader } from '../../approvals.style'

const ApprovalGroup = (props: {
  approvals: TokenApproval[]
  groupBy: TokenApprovalGroupBy
  isDisabled: boolean
  onRevoke: (approvals: TokenApproval[]) => void
}) => {
  const { approvals, groupBy, isDisabled, onRevoke } = props
  const [approval] = approvals
  const { accountId, chainId, spenderAddress, tokenAddress } = approval

  // hooks
  const token = useApprovalToken(approval)
  const { data: network } = useGetNetworkQuery({
    chainId,
    coin: accountId.coin,
  })
  const { riskLabel } = useFiatAtRisk(approvals)

  // render
  return (
    <List>
      <GroupHeader>
        {groupBy === 'spenderAddress' ? (
          <SpenderIcon network={network} />
        ) : (
          <TokenIcon
            token={token}
            network={network}
          />
        )}
        <Column
          alignItems='flex-start'
          flex={1}
          gap='2px'
        >
          {groupBy === 'spenderAddress' ? (
            <ContractLink
              address={spenderAddress}
              chainId={chainId}
              coin={accountId.coin}
            />
          ) : (
            <Text
              variant='default.semibold'
              textColor='primary'
              textAlign='left'
            >
              {token?.name || reduceAddress(tokenAddress)}
            </Text>
          )}
          <Text
            variant='small.regular'
            textColor='tertiary'
            textAlign='left'
          >
            {[network?.chainName, riskLabel].filter(Boolean).join(' \u00b7 ')}
          </Text>
        </Column>
        {approvals.length > 1 && (
          <InlineButton
            kind='plain'
            size='small'
            isDisabled={isDisabled}
            onClick={() => onRevoke(approvals)}
          >
            {formatLocale(S.BRAVE_WALLET_APPROVALS_REVOKE_ALL, {
              $1: approvals.length.toString(),
            })}
          </InlineButton>
        )}
      </GroupHeader>
      {approvals.map((item) => (
        <ApprovalItem
          key={getTokenApprovalKey(item)}
          approval={item}
          groupBy={groupBy}
          isDisabled={isDisabled}
          onRevoke={onRevoke}
        />
      ))}
    </List>
  )
}

/** Shows who can take which tokens, and lets the user stop them. */
export const ApprovalList = ({
  groupBy,
}: {
  groupBy: TokenApprovalGroupBy
}) => {
  // queries
  const { data, isError } = useGetTokenApprovalsQuery()
  const { data: networks } = useGetVisibleNetworksQuery()

  // mutations
  const [
    revokeTokenApprovals,
    { isError: hasRevokeError, isLoading: isRevoking },
  ] = useRevokeTokenApprovalsMutation()

  // memos
  const groups = React.useMemo(
    () => groupTokenApprovals(data?.approvals ?? [], groupBy),
    [data, groupBy],
  )

  // computed
  const unsearchedNetworks = networks.filter(isUnsearchedNetwork)

  // render
  return (
    <Column
      alignItems='stretch'
      gap='16px'
      width='100%'
    >
      {hasRevokeError && (
        <Alert type='error'>
          {getLocale(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR)}
        </Alert>
      )}
      <SearchStatus
        result={
          data && {
            count: data.approvals.length,
            incompleteChainIds: data.incompleteChainIds,
          }
        }
        isError={isError}
        emptyText={getLocale(S.BRAVE_WALLET_APPROVALS_EMPTY)}
        hasUnsearchedNetworks={unsearchedNetworks.length > 0}
      />
      {groups.map(({ key, approvals }) => (
        <ApprovalGroup
          key={key}
          approvals={approvals}
          groupBy={groupBy}
          isDisabled={isRevoking}
          onRevoke={revokeTokenApprovals}
        />
      ))}
      <Text
        variant='small.regular'
        textColor='tertiary'
        textAlign='left'
      >
        {getLocale(S.BRAVE_WALLET_APPROVALS_NOTE)}
      </Text>
      {unsearchedNetworks.length > 0 && (
        <Text
          variant='small.regular'
          textColor='tertiary'
          textAlign='left'
        >
          {formatLocale(S.BRAVE_WALLET_APPROVALS_UNSEARCHED_NOTE, {
            $1: unsearchedNetworks.map(({ chainName }) => chainName).join(', '),
          })}
        </Text>
      )}
    </Column>
  )
}
