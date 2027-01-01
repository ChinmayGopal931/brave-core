// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import { BraveWallet, ReceivedPayment } from '$wallet/constants/types'

// selectors
import { WalletSelectors } from '../selectors'

// options
import { makeNetworkAsset } from '$wallet/options/asset-options'

// utils
import Amount from '$wallet/utils/amount'
import {
  computeFiatAmount,
  getTokenPriceFromRegistry,
} from '$wallet/utils/pricing-utils'

// hooks
import {
  useGetNetworkQuery,
  useGetReceivedPaymentsQuery,
} from '../slices/api.slice'
import { useAccountQuery } from '../slices/api.slice.extra'
import { useSafeWalletSelector } from './use-safe-selector'
import { useAccountSyncStatus } from './use_is_account_syncing'
import { useTokenPrices } from './use_token_prices'

const NO_PAYMENTS: ReceivedPayment[] = []

/** Gets the payments that the shielded Zcash accounts among these received. */
export const useReceivedPayments = (accounts: BraveWallet.AccountInfo[]) => {
  // selectors
  const isZCashShieldedTransactionsEnabled = useSafeWalletSelector(
    WalletSelectors.isZCashShieldedTransactionsEnabled,
  )

  // computed
  const accountIds = isZCashShieldedTransactionsEnabled
    ? accounts
        .map(({ accountId }) => accountId)
        .filter(({ coin }) => coin === BraveWallet.CoinType.ZEC)
    : []

  // hooks
  // Loads the payments again when a sync of any account ends.
  useAccountSyncStatus(accountIds[0])

  // queries
  const { currentData: receivedPayments = NO_PAYMENTS, isLoading } =
    useGetReceivedPaymentsQuery(accountIds.length ? accountIds : skipToken, {
      // Nothing followed the syncs while no list was open.
      refetchOnMountOrArgChange: true,
    })

  return { receivedPayments, isLoading }
}

/** Gets what to show of a received payment. */
export const useReceivedPaymentInfo = (payment: ReceivedPayment) => {
  // queries
  const { account } = useAccountQuery(payment.toAccountId)
  const { data: network } = useGetNetworkQuery({
    chainId: payment.chainId,
    coin: payment.toAccountId.coin,
  })

  // memos
  const assets = React.useMemo(() => [makeNetworkAsset(network)], [network])

  // hooks
  const { fiatCurrency, spotPrices } = useTokenPrices(assets)

  // computed
  const [asset] = assets
  const amount = asset
    ? `+${new Amount(payment.amount)
        .divideByDecimals(asset.decimals)
        .formatAsAsset(undefined, asset.symbol)}`
    : ''
  const fiatValue =
    asset && getTokenPriceFromRegistry(spotPrices, asset)
      ? computeFiatAmount({
          spotPrices,
          value: payment.amount,
          token: asset,
        }).formatAsFiat(fiatCurrency)
      : ''

  return { account, amount, asset, fiatValue, network }
}
