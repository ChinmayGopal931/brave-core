// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'
import type { EarnBalance } from '$wallet/utils/earn_balance_utils'
import type { EarnRate } from '$wallet/utils/earn_rate_utils'
import {
  ACCOUNT_TAG_IDS,
  WalletApiEndpointBuilderParams,
} from '../api-base.slice'

// options
import {
  EARN_OPTIONS,
  EarnOptionId,
  EarnPlaceId,
} from '$wallet/options/earn_options'

// utils
import { handleEndpointError } from '$wallet/utils/api-utils'
import {
  getEarnMoves,
  getEthBalances,
  getSolanaBalances,
} from './earn/earn_balances'
import { getEarnRate, getSolanaRate } from './earn/earn_rates'
import { addEarnTransactions, EarnRequest } from './earn/earn_transactions'

export type EarnRates = Partial<Record<EarnOptionId, EarnRate>>

/** What all accounts have, and what they deposited. */
export interface EarnBalances {
  balances: EarnBalance[]
  /** Tells that the balances of some accounts couldn't be read. */
  isIncomplete: boolean
}

export const earnEndpoints = ({
  mutation,
  query,
}: WalletApiEndpointBuilderParams) => {
  return {
    /** Gets the rates of all options of a place on Ethereum. */
    getEarnRates: query<EarnRates, Exclude<EarnPlaceId, 'solana'>>({
      queryFn: async (placeId, { endpoint }, _extraOptions, baseQuery) => {
        try {
          const { data: api } = baseQuery(undefined)
          const rates = await Promise.all(
            EARN_OPTIONS.filter((option) => option.placeId === placeId).map(
              async (option) => [option.id, await getEarnRate(api, option)],
            ),
          )
          return { data: Object.fromEntries(rates) }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            `Unable to get the rates of ${placeId}`,
            error,
          )
        }
      },
    }),

    getSolanaStaking: query<EarnRate, void>({
      queryFn: async (_arg, { endpoint }, _extraOptions, baseQuery) => {
        try {
          return { data: await getSolanaRate(baseQuery(undefined).data) }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to get the validators of Solana',
            error,
          )
        }
      },
    }),

    getEarnBalances: query<EarnBalances, void>({
      queryFn: async (_arg, { endpoint }, _extraOptions, baseQuery) => {
        try {
          const { cache, data: api } = baseQuery(undefined)
          const { accounts } = await cache.getAllAccounts()
          const results = await Promise.allSettled(
            accounts.map(({ accountId }) =>
              accountId.coin === BraveWallet.CoinType.ETH
                ? getEthBalances(api, accountId)
                : accountId.coin === BraveWallet.CoinType.SOL
                  ? getSolanaBalances(api, accountId)
                  : [],
            ),
          )
          return {
            data: {
              balances: results.flatMap((result) =>
                result.status === 'fulfilled' ? result.value : [],
              ),
              isIncomplete: results.some(({ status }) => status === 'rejected'),
            },
          }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to get what the accounts earn with',
            error,
          )
        }
      },
      providesTags: [{ type: 'AccountInfos', id: ACCOUNT_TAG_IDS.REGISTRY }],
    }),

    /** Sums up what transactions of an account put into a place. */
    getEarnMoves: query<
      { shares: string; amount: string },
      { optionId: EarnOptionId; address: string; txHashes: string[] }
    >({
      queryFn: async (
        { address, optionId, txHashes },
        { endpoint },
        _extraOptions,
        baseQuery,
      ) => {
        try {
          const { data: api } = baseQuery(undefined)
          const { shares, amount } = await getEarnMoves(
            api,
            optionId,
            address,
            txHashes,
          )
          return {
            data: { shares: shares.toString(), amount: amount.toString() },
          }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to get what an account deposited',
            error,
          )
        }
      },
    }),

    /** Adds transactions that the user must confirm. */
    addEarnTransactions: mutation<boolean, EarnRequest>({
      queryFn: async (request, { endpoint }, _extraOptions, baseQuery) => {
        try {
          await addEarnTransactions(baseQuery(undefined).data, request)
          return { data: true }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to add the transactions',
            error,
          )
        }
      },
      invalidatesTags: ['Transactions'],
    }),
  }
}
