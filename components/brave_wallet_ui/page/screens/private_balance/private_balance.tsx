// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'
import Alert from '@brave/nala/react/alert'
import Label from '@brave/nala/react/label'
import ProgressRing from '@brave/nala/react/progressRing'
import SegmentedControl from '@brave/nala/react/segmentedControl'
import SegmentedControlItem from '@brave/nala/react/segmentedControlItem'

// types
import {
  BraveWallet,
  SupportedTestNetworks,
  WalletRoutes,
} from '$wallet/constants/types'

// queries
import {
  useGetNetworkQuery,
  useGetTransactionsQuery,
} from '$wallet/common/slices/api.slice'

// hooks
import { useShieldedBalance } from '$wallet/common/hooks/use_shielded_balance'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import {
  formatUsdc,
  getShieldDeposit,
  getRecoverableNotes,
  getShieldExit,
} from '$wallet/utils/shield_utils'
import {
  isEarnEnabled,
  isGaslessSwapEnabled,
} from '$wallet/utils/feature_utils'
import { isTransactionInProgress } from '$wallet/utils/tx-utils'

// components
import {
  PageTitleHeader, //
} from '$wallet/page/components/card_headers/page_title_header'
import {
  WalletPageWrapper, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper'
import {
  PaymentResult,
  SentPayment,
} from './components/payment_result/payment_result'
import { PrivateEarn } from './components/private_earn/private_earn'
import { SendForm } from './components/send_form/send_form'
import { ShieldForm } from './components/shield_form/shield_form'
import {
  WaitingDeposits, //
} from './components/waiting_deposits/waiting_deposits'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import {
  BalanceCard, //
} from '../shared-screen-components/balance_card/balance_card.style'
import { ShieldIcon, WaitingRow } from './private_balance.style'

type View = 'shield' | 'send' | 'earn'

/** Moves USDC into a private balance and pays from it. */
export const PrivateBalance = () => {
  // state
  const [view, setView] = React.useState<View>('shield')
  // Not in the form, which can disappear while a payment is on its way.
  const [sentPayment, setSentPayment] = React.useState<SentPayment>()

  // queries
  const { data: transactions } = useGetTransactionsQuery({
    accountId: null,
    // Only the balance tells the network, and that can take a while.
    chainId: null,
    coinType: BraveWallet.CoinType.ETH,
  })

  // computed
  const deposits = transactions?.filter(getShieldDeposit) ?? []
  const needsConfirmation = deposits.some(
    ({ txStatus }) => txStatus === BraveWallet.TransactionStatus.Unapproved,
  )
  const isShielding =
    needsConfirmation || deposits.some(isTransactionInProgress)
  const isTakingBack = !!transactions?.some(
    (transaction) =>
      getShieldExit(transaction)
      && (transaction.txStatus === BraveWallet.TransactionStatus.Unapproved
        || isTransactionInProgress(transaction)),
  )

  // hooks
  const { balance, isUnavailable, refresh } = useShieldedBalance(isShielding)

  // queries
  const { data: network } = useGetNetworkQuery(
    balance
      ? { chainId: balance.chainId, coin: BraveWallet.CoinType.ETH }
      : skipToken,
  )

  // computed
  // Without gasless swaps, the ETH for the network would come from an account
  // that others know.
  const canEarn =
    isEarnEnabled()
    && isGaslessSwapEnabled()
    && balance?.chainId === BraveWallet.MAINNET_CHAIN_ID
  const totals = balance?.totals
  const isWaiting = totals && totals.waiting !== '0'
  const recoverableNotes =
    balance && !isUnavailable ? getRecoverableNotes(balance) : []

  // methods
  const onSent = (payment: SentPayment) => {
    setSentPayment(payment)
    refresh()
  }

  // render
  return (
    <WalletPageWrapper
      wrapContentInBox
      useCardInPanel
      cardHeader={
        <PageTitleHeader
          title={getLocale(S.BRAVE_WALLET_TOP_NAV_PRIVATE_BALANCE)}
          expandRoute={WalletRoutes.PrivateBalance}
        />
      }
    >
      <BalanceCard>
        <Row
          gap='8px'
          justifyContent='flex-start'
        >
          <ShieldIcon name='shield-done-filled' />
          <Text
            variant='default.semibold'
            textColor='primary'
          >
            {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_CARD_TITLE)}
          </Text>
          {network && SupportedTestNetworks.includes(network.chainId) && (
            <Label
              color='yellow'
              mode='default'
            >
              {network.chainName}
            </Label>
          )}
        </Row>
        {totals ? (
          <Text
            variant='heading.h1'
            textColor='primary'
          >
            {formatUsdc(totals.ready)}
          </Text>
        ) : (
          !isUnavailable && !balance && <ProgressRing />
        )}
        {(isShielding || isWaiting) && (
          <WaitingRow>
            <ProgressRing />
            <Text
              variant='small.regular'
              textColor='secondary'
              textAlign='left'
            >
              {isWaiting
                ? formatLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_WAITING, {
                    $1: formatUsdc(totals.waiting),
                  })
                : getLocale(
                    needsConfirmation
                      ? S.BRAVE_WALLET_PRIVATE_BALANCE_UNCONFIRMED_DEPOSIT
                      : S.BRAVE_WALLET_PRIVATE_BALANCE_SENDING_DEPOSIT,
                  )}
            </Text>
          </WaitingRow>
        )}
      </BalanceCard>

      {balance && !totals && !isUnavailable && (
        <Alert type='warning'>
          {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_APPROVALS_UNAVAILABLE)}
        </Alert>
      )}
      {balance && recoverableNotes.length > 0 && (
        <WaitingDeposits
          chainId={balance.chainId}
          notes={recoverableNotes}
          isTakingBack={isTakingBack}
        />
      )}

      <Column
        alignItems='stretch'
        gap='16px'
        margin='0px 0px 24px 0px'
        width='100%'
      >
        {isUnavailable && (
          <Alert type='error'>
            {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_UNAVAILABLE_ERROR)}
          </Alert>
        )}
        <Alert type='warning'>
          {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_RISK_WARNING)}
        </Alert>
        {sentPayment && (
          <PaymentResult
            payment={sentPayment}
            onClose={() => setSentPayment(undefined)}
          />
        )}
      </Column>
      {balance && totals && !isUnavailable && (
        <>
          <SegmentedControl
            value={view}
            onChange={({ value }) =>
              setView(value === 'send' || value === 'earn' ? value : 'shield')
            }
          >
            <SegmentedControlItem value='shield'>
              {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_SHIELD_TAB)}
            </SegmentedControlItem>
            <SegmentedControlItem value='send'>
              {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_TAB)}
            </SegmentedControlItem>
            {canEarn && (
              <SegmentedControlItem value='earn'>
                {getLocale(S.BRAVE_WALLET_PRIVATE_EARN_TAB)}
              </SegmentedControlItem>
            )}
          </SegmentedControl>
          {view === 'shield' ? (
            <ShieldForm
              balance={balance}
              isShielding={isShielding}
            />
          ) : view === 'earn' ? (
            <PrivateEarn
              balance={balance}
              onSent={onSent}
            />
          ) : (
            <SendForm
              balance={balance}
              onSent={onSent}
            />
          )}
        </>
      )}
    </WalletPageWrapper>
  )
}
