// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import {
  MAINNET_USDC_CONTRACT_ADDRESS, //
} from '$wallet/common/constants/magics'

// queries
import { useGetTokensRegistryQuery } from '$wallet/common/slices/api.slice'
import {
  selectAllBlockchainTokensFromQueryResult, //
} from '$wallet/common/slices/entities/blockchain-token.entity'

// utils
import {
  findTokenByChainAndContractAddress, //
} from '$wallet/utils/asset-utils'
import { getStocks } from '$wallet/utils/stock_utils'

/** Only knows the list of the wallet, not what sites or users added. */
export const useStocks = () => {
  // queries
  const { data: tokens, isLoading } = useGetTokensRegistryQuery(undefined, {
    selectFromResult: (result) => ({
      data: selectAllBlockchainTokensFromQueryResult(result),
      isLoading: result.isLoading,
    }),
  })

  // memos
  const stocks = React.useMemo(() => getStocks(tokens), [tokens])
  const usdc = React.useMemo(
    () =>
      findTokenByChainAndContractAddress(
        MAINNET_USDC_CONTRACT_ADDRESS,
        BraveWallet.MAINNET_CHAIN_ID,
        BraveWallet.CoinType.ETH,
        tokens,
      ),
    [tokens],
  )

  return { isLoading, stocks, usdc }
}
