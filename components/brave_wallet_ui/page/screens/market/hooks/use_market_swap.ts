// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// selectors
import { useSafeUISelector } from '$wallet/common/hooks/use-safe-selector'
import { UISelectors } from '$wallet/common/selectors'
import {
  selectAllBlockchainTokensFromQueryResult, //
} from '$wallet/common/slices/entities/blockchain-token.entity'

// queries
import {
  useGetSwapSupportedNetworksQuery,
  useGetTokensRegistryQuery,
} from '$wallet/common/slices/api.slice'
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'

// options
import { makeNetworkAsset } from '$wallet/options/asset-options'

// utils
import {
  getDoesTokenSupportBridge,
  getDoesTokenSupportSwap,
  isNativeAsset,
} from '$wallet/utils/asset-utils'
import { getRichestAccount } from '$wallet/utils/balance-utils'
import { getPersistedTokenBalances } from '$wallet/utils/local-storage-utils'
import { networkSupportsAccount } from '$wallet/utils/network-utils'
import { makeSwapOrBridgeRoute } from '$wallet/utils/routes-utils'

const USDC_ID = 'usd-coin'

/**
 * Finds the route on which the user swaps to a coin of the market list. They
 * pay with the main coin of its network, from the account that has the most of
 * it. They get the main coin of another network for ETH, and ETH for USDC.
 */
export const useMarketSwap = () => {
  // selectors
  const isIOS = useSafeUISelector(UISelectors.isIOS)

  // queries
  const { accounts } = useAccountsQuery()
  const { data: networks = [] } = useGetSwapSupportedNetworksQuery()
  const { knownTokens } = useGetTokensRegistryQuery(undefined, {
    selectFromResult: (result) => ({
      knownTokens: selectAllBlockchainTokensFromQueryResult(result),
    }),
  })

  // computed
  // The last known ones, because the list doesn't need to ask servers about the
  // accounts.
  const balances = React.useMemo(() => getPersistedTokenBalances(), [])

  const tokensById = React.useMemo(() => {
    const chainIds = networks.map(({ chainId }) => chainId)
    const tokens = new Map<string, BraveWallet.BlockchainToken>()
    for (const token of knownTokens) {
      // Ethereum comes first, so it is the network of a token on many networks.
      if (
        !tokens.has(token.coingeckoId)
        && chainIds.includes(token.chainId)
        && getDoesTokenSupportSwap(token)
      ) {
        tokens.set(token.coingeckoId, token)
      }
    }
    return tokens
  }, [knownTokens, networks])

  // methods
  const getSwapRoute = React.useCallback(
    ({ id, symbol }: BraveWallet.CoinMarket) => {
      const findNetwork = (chainId?: string) =>
        networks.find((network) => network.chainId === chainId)
      const findAccounts = (token?: BraveWallet.BlockchainToken) => {
        const network = findNetwork(token?.chainId)
        return accounts.filter(
          ({ accountId }) =>
            network && networkSupportsAccount(network, accountId),
        )
      }

      // Main coins have no ID. They come first because some of them also have a
      // token on another network, such as the old BNB on Ethereum.
      const mainCoin = makeNetworkAsset(
        networks.find(
          (network) => network.symbol.toLowerCase() === symbol.toLowerCase(),
        ),
      )
      const toToken = mainCoin ?? tokensById.get(id)
      if (!toToken || !getDoesTokenSupportBridge(toToken)) {
        return undefined
      }

      const fromToken = !isNativeAsset(toToken)
        ? makeNetworkAsset(findNetwork(toToken.chainId))
        : toToken.chainId === BraveWallet.MAINNET_CHAIN_ID
          ? tokensById.get(USDC_ID)
          : makeNetworkAsset(findNetwork(BraveWallet.MAINNET_CHAIN_ID))
      const fromAccount = getRichestAccount(
        findAccounts(fromToken),
        fromToken,
        balances,
      )
      const isBridge = fromToken?.chainId !== toToken.chainId
      if (!fromToken || !fromAccount || (isBridge && isIOS)) {
        return undefined
      }

      const toAccounts = findAccounts(toToken)
      const toAccount = toAccounts.includes(fromAccount)
        ? fromAccount
        : toAccounts[0]
      return makeSwapOrBridgeRoute({
        fromToken,
        fromAccount,
        toToken,
        toAccountId: toAccount?.accountId,
        routeType: isBridge ? 'bridge' : 'swap',
      })
    },
    [accounts, balances, isIOS, networks, tokensById],
  )

  return { getSwapRoute }
}
