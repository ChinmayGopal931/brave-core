// Copyright (c) 2023 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../../../constants/types'
import { WalletApiEndpointBuilderParams } from '../api-base.slice'

// utils
import { isGaslessSwapPair } from '$wallet/utils/asset-utils'
import { isHardwareAccount } from '$wallet/utils/account-utils'
import { isGaslessSwapEnabled } from '$wallet/utils/feature_utils'
import { handleEndpointError } from '../../../utils/api-utils'

export const swapEndpoints = ({
  mutation,
  query,
}: WalletApiEndpointBuilderParams) => {
  return {
    generateSwapQuote: mutation<
      {
        response: BraveWallet.SwapQuoteUnion | null
        fees: BraveWallet.SwapFees | null
        error: BraveWallet.SwapErrorUnion | null
        errorString: string
      },
      BraveWallet.SwapQuoteParams
    >({
      queryFn: async (params, { endpoint }, extraOptions, baseQuery) => {
        const { swapService } = baseQuery(undefined).data
        try {
          const result = await swapService.getQuote(params)

          if (result.errorString) {
            console.log(`generateSwapQuote API error: ${result.errorString}`)
          }

          // The browser signs gasless swaps itself, so it needs the key.
          const canSwapGasless =
            isGaslessSwapEnabled()
            && !isHardwareAccount(params.fromAccountId)
            && isGaslessSwapPair(params)
          const gate3Quote = result.response?.gate3Quote
          if (gate3Quote && !canSwapGasless) {
            gate3Quote.routes = gate3Quote.routes.filter(
              ({ provider }) => provider !== BraveWallet.SwapProvider.kGasless,
            )
          }

          return {
            data: result,
          }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to generate Brave Swap quote',
            error,
          )
        }
      },
    }),

    generateSwapTransaction: mutation<
      {
        response: BraveWallet.SwapTransactionUnion | null
        error: BraveWallet.SwapErrorUnion | null
        errorString: string
      },
      BraveWallet.SwapTransactionParamsUnion
    >({
      queryFn: async (params, { endpoint }, extraOptions, baseQuery) => {
        const { swapService } = baseQuery(undefined).data
        try {
          const result = await swapService.getTransaction(params)
          return {
            data: result,
          }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to generate Brave Swap transaction',
            error,
          )
        }
      },
    }),

    submitGaslessSwap: mutation<
      {
        txHash: string
        error: BraveWallet.Gate3SwapError | null
        errorString: string
      },
      {
        params: BraveWallet.SwapQuoteParams
        route: BraveWallet.Gate3SwapRoute
      }
    >({
      queryFn: async (
        { params, route },
        { endpoint },
        extraOptions,
        baseQuery,
      ) => {
        const { swapService } = baseQuery(undefined).data
        try {
          return {
            data: await swapService.submitGaslessSwap(params, route),
          }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to submit gasless swap',
            error,
          )
        }
      },
    }),

    getSwapStatus: query<
      {
        response: BraveWallet.Gate3SwapStatus | null
        error: BraveWallet.Gate3SwapError | null
        errorString: string
      },
      BraveWallet.Gate3SwapStatusParams | undefined
    >({
      queryFn: async (params, { endpoint }, extraOptions, baseQuery) => {
        if (!params) {
          return {
            data: {
              response: null,
              error: null,
              errorString: '',
            },
          }
        }

        const { swapService } = baseQuery(undefined).data
        try {
          const result = await swapService.getStatus(params)

          if (result.errorString) {
            console.log(`getSwapStatus API error: ${result.errorString}`)
          }

          return {
            data: result,
          }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to get swap status',
            error,
          )
        }
      },
    }),
  }
}
