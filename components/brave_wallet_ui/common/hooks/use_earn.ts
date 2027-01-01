// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import { BraveWallet } from '$wallet/constants/types'
import type { EarnRates } from '../slices/endpoints/earn.endpoints'

// queries
import {
  useGetEarnBalancesQuery,
  useGetEarnRatesQuery,
  useGetNetworksQuery,
  useGetSolanaStakingQuery,
  useGetTransactionsQuery,
} from '../slices/api.slice'
import { useGetCombinedTokensListQuery } from '../slices/api.slice.extra'
import {
  defaultQuerySubscriptionOptions,
  querySubscriptionOptions60s,
  querySubscriptionOptions5m,
} from '../slices/constants'

// options
import { makeNetworkAsset } from '$wallet/options/asset-options'
import {
  EARN_OPTIONS,
  EarnOption,
  EarnOptionId,
} from '$wallet/options/earn_options'

// utils
import { findTokenByChainAndContractAddress } from '$wallet/utils/asset-utils'
import { getEarnAction } from '$wallet/utils/earn_transaction_utils'
import {
  computeFiatAmount,
  getTokenPriceFromRegistry,
} from '$wallet/utils/pricing-utils'
import { isTransactionInProgress } from '$wallet/utils/tx-utils'

// hooks
import { useTokenPrices } from './use_token_prices'

/** The coins that can earn, by the id of the option. */
export const useEarnTokens = () => {
  const { data: tokens } = useGetCombinedTokensListQuery()
  const { data: networks } = useGetNetworksQuery()
  return React.useMemo(
    (): Partial<Record<EarnOptionId, BraveWallet.BlockchainToken>> =>
      Object.fromEntries(
        EARN_OPTIONS.map(({ assetAddress, chainId, coin, id }) => {
          if (assetAddress) {
            return [
              id,
              findTokenByChainAndContractAddress(
                assetAddress,
                chainId,
                coin,
                tokens,
              ),
            ]
          }
          const network = networks?.find(
            (other) => other.coin === coin && other.chainId === chainId,
          )
          return [
            id,
            network && {
              ...makeNetworkAsset(network),
              zcashTokenType: BraveWallet.ZCashTokenType.kNone,
            },
          ]
        }),
      ),
    [networks, tokens],
  )
}

/** Values amounts of coins that can earn. */
export const useEarnFiat = () => {
  // hooks
  const tokens = useEarnTokens()
  const { fiatCurrency, spotPrices } = useTokenPrices(
    React.useMemo(() => Object.values(tokens), [tokens]),
  )

  // methods
  /** Returns undefined if the price isn't known. */
  const getFiat = (optionId: EarnOptionId, value: string) => {
    const token = tokens[optionId]
    return token && getTokenPriceFromRegistry(spotPrices, token)
      ? computeFiatAmount({ spotPrices, token, value })
      : undefined
  }

  return { fiatCurrency, getFiat }
}

/** Asks the place of an option, and no other place. */
export const useEarnRate = (option?: EarnOption) => {
  const isSolana = option?.placeId === 'solana'
  const { data: rates, isLoading: isRateLoading } = useGetEarnRatesQuery(
    !option || option.placeId === 'solana' ? skipToken : option.placeId,
    querySubscriptionOptions60s,
  )
  const { data: staking, isLoading: isStakingLoading } =
    useGetSolanaStakingQuery(
      isSolana ? undefined : skipToken,
      querySubscriptionOptions5m,
    )
  return {
    isLoading: isRateLoading || isStakingLoading,
    rate: isSolana ? staking : option && rates?.[option.id],
  }
}

/** Asks every place. */
export const useEarnRates = (): EarnRates => {
  const { data: aaveRates } = useGetEarnRatesQuery(
    'aave',
    querySubscriptionOptions60s,
  )
  const { data: lidoRates } = useGetEarnRatesQuery(
    'lido',
    querySubscriptionOptions60s,
  )
  const { data: skyRates } = useGetEarnRatesQuery(
    'sky',
    querySubscriptionOptions60s,
  )
  const { data: sol } = useGetSolanaStakingQuery(
    undefined,
    querySubscriptionOptions5m,
  )
  return { ...aaveRates, ...lidoRates, ...skyRates, sol }
}

export const useEarnBalances = () => {
  const { data, isError, isLoading, refetch } = useGetEarnBalancesQuery(
    undefined,
    defaultQuerySubscriptionOptions,
  )
  return {
    balances: data?.balances ?? [],
    isIncomplete: isError || !!data?.isIncomplete,
    isLoading,
    refetch,
  }
}

/** Accounts with a deposit or withdrawal on its way. */
export const usePendingEarnAccounts = (
  option?: EarnOption,
  accountKey?: string,
) => {
  // queries
  const { data: ethTransactions = [] } = useGetTransactionsQuery({
    accountId: null,
    chainId: BraveWallet.MAINNET_CHAIN_ID,
    coinType: BraveWallet.CoinType.ETH,
  })
  const { data: solanaTransactions = [] } = useGetTransactionsQuery({
    accountId: null,
    chainId: BraveWallet.SOLANA_MAINNET,
    coinType: BraveWallet.CoinType.SOL,
  })

  return React.useMemo(() => {
    const pending = new Set<string>()
    for (const tx of [...ethTransactions, ...solanaTransactions]) {
      const key = tx.fromAccountId.uniqueKey
      if (accountKey !== undefined && key !== accountKey) {
        continue
      }
      const action = isTransactionInProgress(tx) ? getEarnAction(tx) : undefined
      // DAI and USDS become the same deposit. Only SOL has no receipt.
      if (
        action
        && (!option
          || action.option.receipt?.address === option.receipt?.address)
      ) {
        pending.add(key)
      }
    }
    return pending
  }, [accountKey, ethTransactions, option, solanaTransactions])
}
