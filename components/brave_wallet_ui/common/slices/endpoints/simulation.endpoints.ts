// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'
import { WalletApiEndpointBuilderParams } from '../api-base.slice'

// utils
import { TX_CACHE_TAGS } from '$wallet/utils/query-cache-utils'

export const simulationEndpoints = ({
  query,
}: WalletApiEndpointBuilderParams) => ({
  /** Null if the node of the network can't tell what a transaction does. */
  getEvmSimulation: query<BraveWallet.EvmSimulationResult | null, string>({
    queryFn: async (transactionId, _api, _extraOptions, baseQuery) => {
      const { simulationService } = baseQuery(undefined).data
      const { result, error } =
        await simulationService.simulateEvmTransaction(transactionId)
      return {
        data:
          error === BraveWallet.ProviderError.kSuccess
            ? (result ?? null)
            : null,
      }
    },
    // The user can change the transaction before confirming it.
    providesTags: (_result, _error, id) => [TX_CACHE_TAGS.ID(id)],
  }),
})
