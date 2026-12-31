// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Button from '@brave/nala/react/button'
import Icon from '@brave/nala/react/icon'
import SegmentedControl from '@brave/nala/react/segmentedControl'
import SegmentedControlItem from '@brave/nala/react/segmentedControlItem'

// types
import { WalletRoutes } from '$wallet/constants/types'

// queries
import {
  useGetAccountDelegationsQuery,
  useGetTokenApprovalsQuery,
  useGetVisibleNetworksQuery,
} from '$wallet/common/slices/api.slice'

// hooks
import { useFiatAtRisk } from './hooks/use_fiat_at_risk'

// utils
import {
  isUnsearchedNetwork,
  TokenApprovalGroupBy,
} from '$wallet/utils/approval_utils'
import { getLocale } from '$web-common/locale'

// components
import {
  PageTitleHeader, //
} from '$wallet/page/components/card_headers/page_title_header'
import {
  WalletPageWrapper, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper'
import {
  AccountDelegations, //
} from './components/account_delegations/account_delegations'
import { ApprovalList } from './components/approval_list/approval_list'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import { Controls } from './approvals.style'

type View = TokenApprovalGroupBy | 'delegations'

const DELEGATIONS_LABEL = 'EIP-7702'

/** Shows who can take tokens from the accounts, and lets the user stop them. */
export const Approvals = () => {
  // state
  const [view, setView] = React.useState<View>('spenderAddress')

  // queries
  const {
    data: { approvals, incompleteChainIds } = {
      approvals: [],
      incompleteChainIds: [],
    },
    isFetching: isFetchingApprovals,
    refetch: refetchApprovals,
  } = useGetTokenApprovalsQuery()
  const {
    data: accountDelegations,
    isFetching: isFetchingDelegations,
    refetch: refetchDelegations,
  } = useGetAccountDelegationsQuery()
  const { data: networks } = useGetVisibleNetworksQuery()

  // computed
  // A contract that acts for an account can take everything in it.
  const hasNoDelegation =
    !!accountDelegations
    && !accountDelegations.delegations.length
    && !accountDelegations.incompleteChainIds.length

  // hooks
  const { riskLabel } = useFiatAtRisk(
    approvals,
    hasNoDelegation
      && !incompleteChainIds.length
      && !networks.some(isUnsearchedNetwork),
  )

  // render
  return (
    <WalletPageWrapper
      wrapContentInBox
      cardHeader={
        <PageTitleHeader
          title={getLocale(S.BRAVE_WALLET_TOP_NAV_APPROVALS)}
          expandRoute={WalletRoutes.Approvals}
        />
      }
      useCardInPanel={true}
    >
      <Column
        alignItems='flex-start'
        gap='4px'
        width='100%'
      >
        {approvals.length > 0 && riskLabel && (
          <Text
            variant='heading.h2'
            textColor='primary'
          >
            {riskLabel}
          </Text>
        )}
        <Text
          variant='default.regular'
          textColor='secondary'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_APPROVALS_DESCRIPTION)}
        </Text>
      </Column>

      <Controls>
        <Row width='unset'>
          <SegmentedControl
            size='small'
            value={view}
            onChange={({ value }) => setView(value as View)}
          >
            <SegmentedControlItem value='spenderAddress'>
              {getLocale(S.BRAVE_WALLET_APPROVALS_BY_CONTRACT)}
            </SegmentedControlItem>
            <SegmentedControlItem value='tokenAddress'>
              {getLocale(S.BRAVE_WALLET_APPROVALS_BY_ASSET)}
            </SegmentedControlItem>
            <SegmentedControlItem value='delegations'>
              {DELEGATIONS_LABEL}
            </SegmentedControlItem>
          </SegmentedControl>
        </Row>
        <Row width='unset'>
          <Button
            kind='plain'
            size='small'
            isLoading={isFetchingApprovals || isFetchingDelegations}
            onClick={() => {
              refetchApprovals()
              refetchDelegations()
            }}
          >
            <Icon
              slot='icon-before'
              name='refresh'
            />
            {getLocale(S.BRAVE_WALLET_APPROVALS_REFRESH)}
          </Button>
        </Row>
      </Controls>

      {view === 'delegations' ? (
        <AccountDelegations />
      ) : (
        <ApprovalList groupBy={view} />
      )}
    </WalletPageWrapper>
  )
}
