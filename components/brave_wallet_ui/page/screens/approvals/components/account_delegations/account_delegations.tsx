// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'

// queries
import { useAccountQuery } from '$wallet/common/slices/api.slice.extra'
import {
  useGetAccountDelegationsQuery,
  useGetNetworkQuery,
  useRemoveAccountDelegationMutation,
} from '$wallet/common/slices/api.slice'

// utils
import { AccountDelegation } from '$wallet/utils/approval_utils'
import { formatLocale, getLocale } from '$web-common/locale'

// components
import {
  CreateAccountIcon, //
} from '$wallet/components/shared/create-account-icon/create-account-icon'
import {
  IconWithNetwork, //
} from '$wallet/components/shared/token_icon/token_icon'
import { ContractLink } from '../contract_link/contract_link'
import { SearchStatus } from '../search_status/search_status'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import {
  InlineButton, //
} from '$wallet/page/screens/shared-screen-components/form/form.style'
import {
  List,
  ListRow,
} from '$wallet/page/screens/shared-screen-components/list/list.style'

const DelegationItem = (props: {
  delegation: AccountDelegation
  isDisabled: boolean
  onRemove: (delegation: AccountDelegation) => void
}) => {
  const { delegation, isDisabled, onRemove } = props
  const { accountId, chainId, contractAddress } = delegation

  // queries
  const { data: network } = useGetNetworkQuery({
    chainId,
    coin: accountId.coin,
  })
  const { account } = useAccountQuery(accountId)

  // render
  return (
    <ListRow>
      <IconWithNetwork network={network}>
        <CreateAccountIcon
          account={account}
          size='big'
          round
        />
      </IconWithNetwork>
      <Column
        alignItems='flex-start'
        flex={1}
        gap='2px'
      >
        <Text
          variant='default.semibold'
          textColor='primary'
          textAlign='left'
        >
          {account
            && network
            && formatLocale(
              S.BRAVE_WALLET_PORTFOLIO_ASSET_NETWORK_DESCRIPTION,
              { $1: account.name, $2: network.chainName },
            )}
        </Text>
        <Row
          flexWrap='wrap'
          gap='8px'
          justifyContent='flex-start'
        >
          <Text
            variant='small.regular'
            textColor='tertiary'
          >
            {getLocale(S.BRAVE_WALLET_CONTRACT)}
          </Text>
          <ContractLink
            address={contractAddress}
            chainId={chainId}
            coin={accountId.coin}
          />
        </Row>
      </Column>
      <InlineButton
        kind='outline'
        size='small'
        isDisabled={isDisabled}
        onClick={() => onRemove(delegation)}
      >
        {getLocale(S.BRAVE_WALLET_ACCOUNTS_REMOVE)}
      </InlineButton>
    </ListRow>
  )
}

/**
 * Shows which contracts can act for the accounts (EIP-7702), and lets the user
 * stop them.
 */
export const AccountDelegations = () => {
  // queries
  const { data, isError } = useGetAccountDelegationsQuery()

  // mutations
  const [
    removeAccountDelegation,
    { isError: hasRemoveError, isLoading: isRemoving },
  ] = useRemoveAccountDelegationMutation()

  // render
  return (
    <Column
      alignItems='stretch'
      gap='16px'
      width='100%'
    >
      {hasRemoveError && (
        <Alert type='error'>
          {getLocale(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR)}
        </Alert>
      )}
      <Text
        variant='small.regular'
        textColor='secondary'
        textAlign='left'
      >
        {getLocale(S.BRAVE_WALLET_DELEGATIONS_DESCRIPTION)}
      </Text>
      <SearchStatus
        result={
          data && {
            count: data.delegations.length,
            incompleteChainIds: data.incompleteChainIds,
          }
        }
        isError={isError}
        emptyText={getLocale(S.BRAVE_WALLET_DELEGATIONS_EMPTY)}
      />
      {!!data?.delegations.length && (
        <List>
          {data.delegations.map((delegation) => (
            <DelegationItem
              key={delegation.accountId.uniqueKey + delegation.chainId}
              delegation={delegation}
              isDisabled={isRemoving}
              onRemove={removeAccountDelegation}
            />
          ))}
        </List>
      )}
      <Text
        variant='small.regular'
        textColor='tertiary'
        textAlign='left'
      >
        {getLocale(S.BRAVE_WALLET_DELEGATIONS_NOTE)}
      </Text>
    </Column>
  )
}
