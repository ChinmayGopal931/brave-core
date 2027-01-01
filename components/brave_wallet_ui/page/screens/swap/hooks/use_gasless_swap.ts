// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { useCallback, useState } from 'react'

// Types / constants
import { GaslessSwap, SwapParams } from '../constants/types'
import { BraveWallet } from '$wallet/constants/types'

// Utils
import { toMojoUnion } from '$wallet/utils/mojo-utils'
import { makeGate3Error, makeGate3QuoteParams } from '../swap.utils'

// Query hooks
import {
  useGenerateSwapTransactionMutation, //
} from '$wallet/common/slices/api.slice'

export function useGaslessSwap(params: SwapParams) {
  const [gaslessSwap, setGaslessSwap] = useState<GaslessSwap>()
  const [generateSwapTransaction] = useGenerateSwapTransactionMutation()

  /** Gets the order the user has to sign. Returns an error if that fails. */
  const prepareGaslessSwap = useCallback(
    async ({ sourceAmount }: BraveWallet.Gate3SwapRoute) => {
      const { fromNetwork, fromToken, toToken } = params
      const quoteParams = makeGate3QuoteParams(
        params,
        BraveWallet.SwapProvider.kGasless,
      )
      if (!quoteParams || !fromNetwork || !fromToken || !toToken) {
        return makeGate3Error('Incomplete parameters for a gasless swap')
      }

      // An order sells a fixed amount, even if the user entered the other one.
      const orderParams = {
        ...quoteParams,
        fromAmount: quoteParams.fromAmount || sourceAmount,
        toAmount: '',
      }

      try {
        const { response, error } = await generateSwapTransaction(
          toMojoUnion(
            {
              gate3TransactionParams: orderParams,
              jupiterTransactionParams: undefined,
              zeroExTransactionParams: undefined,
            },
            'gate3TransactionParams',
          ),
        ).unwrap()

        const route = response?.gate3Route
        const order = route?.transactionParams?.gaslessTransactionParams
        if (!route || !order) {
          return error ?? makeGate3Error('No gasless route returned from Gate3')
        }

        setGaslessSwap({
          network: fromNetwork,
          fromToken,
          toToken,
          params: orderParams,
          route,
          order,
        })
        return undefined
      } catch (e) {
        return makeGate3Error(`Error getting gasless swap: ${e}`)
      }
    },
    [generateSwapTransaction, params],
  )

  const closeGaslessSwap = useCallback(() => setGaslessSwap(undefined), [])

  return { gaslessSwap, prepareGaslessSwap, closeGaslessSwap }
}
