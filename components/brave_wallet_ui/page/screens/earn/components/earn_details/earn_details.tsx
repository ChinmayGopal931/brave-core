// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'
import Alert from '@brave/nala/react/alert'
import SegmentedControl from '@brave/nala/react/segmentedControl'
import SegmentedControlItem from '@brave/nala/react/segmentedControlItem'

// types
import { WalletRoutes } from '$wallet/constants/types'
import type { EarnBalance } from '$wallet/utils/earn_balance_utils'

// queries
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'
import { useGetNetworksQuery } from '$wallet/common/slices/api.slice'

// hooks
import {
  useEarnBalances,
  useEarnRate,
  useEarnTokens,
  usePendingEarnAccounts,
} from '$wallet/common/hooks/use_earn'
import { useExplorer } from '$wallet/common/hooks/explorer'
import { useEarnedAmount } from '../../hooks/use_earned_amount'
import { useValidatorChoice } from '../../hooks/use_validator_choice'

// options
import {
  EARN_PLACES,
  EarnOption,
  getEarnOption,
} from '$wallet/options/earn_options'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { findAccountByUniqueKey } from '$wallet/utils/account-utils'
import Amount from '$wallet/utils/amount'
import {
  formatCoins,
  formatRate,
  getEarnPlaceName,
} from '$wallet/utils/earn_utils'
import { openTab } from '$wallet/utils/routes-utils'

// components
import {
  PageTitleHeader, //
} from '$wallet/page/components/card_headers/page_title_header'
import {
  WalletPageWrapper, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper'
import { SummaryRow } from '$wallet/components/shared/summary_row/summary_row'
import {
  ExploreTokenIcon, //
} from '$wallet/page/screens/explore/components/explore_token_icon/explore_token_icon'
import { Section } from '$wallet/page/screens/shared-screen-components/section/section'
import { DepositForm } from '../deposit_form/deposit_form'
import { EarnFacts } from '../earn_facts/earn_facts'
import { LidoExit } from '../lido_exit/lido_exit'
import { NoRate } from '../no_rate/no_rate'
import { PendingNote } from '../pending_note/pending_note'
import { StakeList } from '../stake_list/stake_list'
import { WithdrawForm } from '../withdraw_form/withdraw_form'

// styles
import { Row, Text } from '$wallet/components/shared/style'
import {
  BalanceCard, //
} from '$wallet/page/screens/shared-screen-components/balance_card/balance_card.style'
import {
  InlineButton,
  Summary,
} from '$wallet/page/screens/shared-screen-components/form/form.style'

type View = 'in' | 'out'

const DepositSummary = (props: {
  balance: EarnBalance
  option: EarnOption
}) => {
  const { balance, option } = props

  // hooks
  const { accounts } = useAccountsQuery()
  const earned = useEarnedAmount(option, balance)

  // render
  return (
    <>
      <SummaryRow
        label={
          findAccountByUniqueKey(accounts, balance.accountId.uniqueKey)?.name
          ?? ''
        }
        value={formatCoins(balance.deposited, option)}
      />
      {earned && (
        <SummaryRow
          label={getLocale(S.BRAVE_WALLET_EARN_EARNED_SO_FAR)}
          value={formatCoins(earned, option)}
        />
      )}
    </>
  )
}

/** Lets the user put coins into one place, and take them out again. */
export const EarnDetails = ({
  option,
  accountKey,
}: {
  option: EarnOption
  accountKey?: string
}) => {
  // routing
  const history = useHistory()

  // state
  const [view, setView] = React.useState<View>('in')

  // hooks
  const token = useEarnTokens()[option.id]
  const { accounts, hasData: hasAccounts } = useAccountsQuery()
  const { isLoading: isRateLoading, rate } = useEarnRate(option)
  const validatorChoice = useValidatorChoice(rate?.staking?.validators)
  const {
    balances: walletBalances,
    isIncomplete,
    isLoading: areBalancesLoading,
    refetch,
  } = useEarnBalances()
  const pendingAccounts = usePendingEarnAccounts(option, accountKey)
  const previousPending = React.useRef(pendingAccounts)
  const { data: networks } = useGetNetworksQuery()
  const openExplorer = useExplorer(
    networks?.find(({ chainId }) => chainId === option.chainId),
  )

  // computed
  const { name, url } = EARN_PLACES[option.placeId]
  // A cached balance can outlive its account. Never fall back to another
  // account while opening a position or refreshing Private Earn.
  const accountKeys = new Set(
    accounts.map(({ accountId }) => accountId.uniqueKey),
  )
  const allBalances = walletBalances.filter(
    ({ accountId }) =>
      accountKeys.has(accountId.uniqueKey)
      && (accountKey === undefined || accountId.uniqueKey === accountKey),
  )
  const balances = allBalances
    .filter(({ optionId }) => optionId === option.id)
    .sort((a, b) => new Amount(b.available).minus(a.available).toNumber())
  const depositOption = option.paysBackAs
    ? getEarnOption(option.paysBackAs)
    : option
  const deposits = allBalances.filter(
    ({ deposited, optionId }) =>
      optionId === depositOption.id && deposited !== '0',
  )
  const currentView = deposits.length ? view : 'in'

  // effects
  React.useEffect(() => {
    if ([...previousPending.current].some((key) => !pendingAccounts.has(key))) {
      refetch()
    }
    previousPending.current = pendingAccounts
  }, [pendingAccounts, refetch])

  // render
  return (
    <WalletPageWrapper
      wrapContentInBox
      useCardInPanel
      cardHeader={
        <PageTitleHeader
          title={formatLocale(S.BRAVE_WALLET_EARN_WITH_COIN, {
            $1: option.symbol,
          })}
          showBackButton
          onBack={() => history.push(WalletRoutes.Earn)}
        />
      }
    >
      <BalanceCard>
        <Row
          gap='12px'
          justifyContent='flex-start'
        >
          <ExploreTokenIcon token={token} />
          <Text
            variant='default.semibold'
            textColor='secondary'
          >
            {getEarnPlaceName(option)}
          </Text>
        </Row>
        <Text
          variant='heading.h1'
          textColor='primary'
        >
          {rate?.perYear !== undefined ? (
            formatLocale(S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR, {
              $1: formatRate(rate.perYear),
            })
          ) : (
            <NoRate isLoading={isRateLoading} />
          )}
        </Text>
        <Text
          variant='small.regular'
          textColor='secondary'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_EARN_RATES_NOTE)}
        </Text>
        {pendingAccounts.size > 0 && <PendingNote />}
      </BalanceCard>

      {(isIncomplete
        || (accountKey !== undefined
          && !areBalancesLoading
          && hasAccounts
          && !balances.length)) && (
        <Section>
          <Alert type='warning'>
            {getLocale(S.BRAVE_WALLET_EARN_BALANCES_INCOMPLETE)}
          </Alert>
        </Section>
      )}

      {deposits.length > 0 && (
        <>
          <Summary>
            {deposits.map((balance) => (
              <DepositSummary
                key={balance.accountId.uniqueKey}
                balance={balance}
                option={depositOption}
              />
            ))}
          </Summary>
          <Row margin='24px 0px 0px'>
            <SegmentedControl
              value={currentView}
              onChange={({ value }) => setView(value === 'out' ? 'out' : 'in')}
            >
              <SegmentedControlItem value='in'>
                {getLocale(S.BRAVE_WALLET_EARN_PUT_IN)}
              </SegmentedControlItem>
              <SegmentedControlItem value='out'>
                {getLocale(S.BRAVE_WALLET_EARN_TAKE_OUT)}
              </SegmentedControlItem>
            </SegmentedControl>
          </Row>
        </>
      )}

      {currentView === 'in' ? (
        <DepositForm
          option={option}
          rate={rate}
          validatorChoice={validatorChoice}
          balances={balances}
          allBalances={allBalances}
          isLoading={isRateLoading || areBalancesLoading || !hasAccounts}
          pendingAccounts={pendingAccounts}
        />
      ) : option.placeId === 'lido' ? (
        <LidoExit
          option={option}
          balances={deposits}
        />
      ) : option.placeId === 'solana' ? (
        <StakeList
          option={option}
          balances={deposits}
          staking={rate?.staking}
          pendingAccounts={pendingAccounts}
        />
      ) : (
        <WithdrawForm
          option={depositOption}
          rate={rate}
          balances={deposits}
          pendingAccounts={pendingAccounts}
        />
      )}

      <EarnFacts
        option={option}
        rate={rate}
      />
      <Row
        gap='24px'
        justifyContent='flex-start'
        padding='16px 0px'
      >
        <InlineButton
          kind='plain'
          size='small'
          onClick={() => openTab(url)}
        >
          {formatLocale(S.BRAVE_WALLET_EARN_ABOUT_PLACE, { $1: name })}
        </InlineButton>
        {option.contractAddress && (
          <InlineButton
            kind='plain'
            size='small'
            onClick={openExplorer('address', option.contractAddress)}
          >
            {getLocale(S.BRAVE_WALLET_EARN_VIEW_CONTRACT)}
          </InlineButton>
        )}
      </Row>
    </WalletPageWrapper>
  )
}
