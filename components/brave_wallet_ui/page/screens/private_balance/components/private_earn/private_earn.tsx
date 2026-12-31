// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'
import ProgressRing from '@brave/nala/react/progressRing'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import { LOCAL_STORAGE_KEYS } from '$wallet/common/constants/local-storage-keys'

// queries
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'
import { useAddAccountMutation } from '$wallet/common/slices/api.slice'

// hooks
import { useEarnBalances } from '$wallet/common/hooks/use_earn'
import { useLocalStorage } from '$wallet/common/hooks/use_local_storage'
import { useWalletTorStatus } from '$wallet/common/hooks/use_wallet_tor_status'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
import { getLocale } from '$web-common/locale'
import { formatCoins } from '$wallet/utils/earn_utils'
import { makeEarnRoute } from '$wallet/utils/routes-utils'

// components
import { SummaryRow } from '$wallet/components/shared/summary_row/summary_row'
import {
  FactList, //
} from '$wallet/page/screens/shared-screen-components/fact_list/fact_list'
import type { SentPayment } from '../payment_result/payment_result'
import { SendForm } from '../send_form/send_form'

// styles
import {
  Form,
  Summary,
} from '$wallet/page/screens/shared-screen-components/form/form.style'

const REFRESH_INTERVAL_MS = 5000

const FACTS = [
  {
    icon: 'user',
    title: S.BRAVE_WALLET_PRIVATE_EARN_ACCOUNT_TITLE,
    description: S.BRAVE_WALLET_PRIVATE_EARN_ACCOUNT_DESCRIPTION,
  },
  {
    icon: 'eye-off',
    title: S.BRAVE_WALLET_PRIVATE_EARN_PAYMENT_TITLE,
    description: S.BRAVE_WALLET_PRIVATE_EARN_PAYMENT_DESCRIPTION,
  },
  {
    icon: 'clock',
    title: S.BRAVE_WALLET_PRIVATE_EARN_GUESS_TITLE,
    description: S.BRAVE_WALLET_PRIVATE_EARN_GUESS_DESCRIPTION,
  },
]

interface Props {
  balance: BraveWallet.ShieldedBalance
  onSent: (payment: SentPayment) => void
}

/** Funds a separate Earn account from the private balance. */
export const PrivateEarn = ({ balance, onSent }: Props) => {
  // routing
  const history = useHistory()

  // state
  const [address, setAddress] = useLocalStorage<string>(
    LOCAL_STORAGE_KEYS.PRIVATE_EARN_ADDRESS,
    '',
  )
  const [isExpectingPayment, setIsExpectingPayment] = React.useState(false)

  // queries
  const { accounts, hasData: hasAccounts } = useAccountsQuery()
  const [addAccount, { isError, isLoading }] = useAddAccountMutation()

  // hooks
  const torStatus = useWalletTorStatus()
  const { balances, isLoading: areBalancesLoading, refetch } = useEarnBalances()

  // computed
  const option = getEarnOption('usdc')
  const account = accounts.find(
    (account) =>
      account.accountId.coin === BraveWallet.CoinType.ETH
      && account.address === address,
  )
  const earnBalance = balances.find(
    ({ accountId, optionId }) =>
      optionId === option.id
      && accountId.uniqueKey === account?.accountId.uniqueKey,
  )
  const available = earnBalance?.available

  // effects
  React.useEffect(() => {
    if (available !== undefined) {
      setIsExpectingPayment(false)
    }
  }, [available])

  // The wallet doesn't send the payment itself, so nothing tells it the end.
  React.useEffect(() => {
    if (!isExpectingPayment) {
      return
    }
    const timer = setInterval(refetch, REFRESH_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [isExpectingPayment, refetch])

  // methods
  const onCreateAccount = async () => {
    const result = await addAccount({
      coin: BraveWallet.CoinType.ETH,
      keyringId: BraveWallet.KeyringId.kDefault,
      accountName: getLocale(S.BRAVE_WALLET_PRIVATE_EARN_ACCOUNT_NAME),
    })
    if ('data' in result) {
      setAddress(result.data.address)
    }
  }

  // render
  const renderAccount = () => {
    if (!hasAccounts || (account && areBalancesLoading)) {
      return <ProgressRing />
    }
    if (!account) {
      return (
        <>
          {isError && (
            <Alert type='error'>
              {getLocale(S.BRAVE_WALLET_PRIVATE_EARN_ACCOUNT_ERROR)}
            </Alert>
          )}
          <Button
            isLoading={isLoading}
            isDisabled={isLoading}
            onClick={onCreateAccount}
          >
            {getLocale(S.BRAVE_WALLET_PRIVATE_EARN_CREATE_ACCOUNT)}
          </Button>
        </>
      )
    }
    if (!earnBalance) {
      return (
        <Alert type='warning'>
          {getLocale(S.BRAVE_WALLET_EARN_BALANCES_INCOMPLETE)}
        </Alert>
      )
    }
    const isFunded =
      earnBalance.available !== '0' || earnBalance.deposited !== '0'
    return (
      <>
        <Summary>
          <SummaryRow
            label={getLocale(S.BRAVE_WALLET_PRIVATE_EARN_READY)}
            value={formatCoins(earnBalance.available, option)}
          />
          <SummaryRow
            label={getLocale(S.BRAVE_WALLET_PRIVATE_EARN_EARNING)}
            value={formatCoins(earnBalance.deposited, option)}
          />
        </Summary>
        {isFunded && (
          <Button
            onClick={() =>
              history.push(
                makeEarnRoute(option.id, account.accountId.uniqueKey),
              )
            }
          >
            {getLocale(S.BRAVE_WALLET_PRIVATE_EARN_OPEN)}
          </Button>
        )}
      </>
    )
  }

  return (
    <>
      <Form>
        {torStatus !== undefined
          && torStatus !== BraveWallet.WalletTorStatus.kConnected && (
            <Alert type='warning'>
              {getLocale(S.BRAVE_WALLET_PRIVATE_EARN_NO_TOR_WARNING)}
            </Alert>
          )}
        {renderAccount()}
        <FactList
          facts={FACTS.map(({ description, icon, title }) => ({
            icon,
            title: getLocale(title),
            texts: [getLocale(description)],
          }))}
        />
      </Form>
      {account && (
        <SendForm
          balance={balance}
          receiver={account}
          onSent={(payment) => {
            setIsExpectingPayment(true)
            onSent(payment)
          }}
        />
      )}
    </>
  )
}
