// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'
import { skipToken } from '@reduxjs/toolkit/query/react'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'

// types
import { BraveWallet } from '$wallet/constants/types'

// queries
import { useGetNetworkQuery } from '$wallet/common/slices/api.slice'

// options
import { makeNetworkAsset } from '$wallet/options/asset-options'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { isGaslessSwapEnabled } from '$wallet/utils/feature_utils'
import { makeSwapOrBridgeRoute } from '$wallet/utils/routes-utils'

interface Props {
  account?: BraveWallet.AccountInfo
  /** The user can swap it for ETH without paying the network in ETH. */
  usdc?: BraveWallet.BlockchainToken
}

/** Tells how an account without ETH can pay the network. */
export const NoEtherHint = ({ account, usdc }: Props) => {
  // routing
  const history = useHistory()

  // queries
  const { data: network } = useGetNetworkQuery(usdc ?? skipToken)

  // computed
  const canSwap =
    usdc?.chainId === BraveWallet.MAINNET_CHAIN_ID && isGaslessSwapEnabled()

  // render
  return (
    <Alert type='info'>
      {formatLocale(
        canSwap
          ? S.BRAVE_WALLET_SWAP_FOR_ETH_HINT
          : S.BRAVE_WALLET_ADD_ETH_HINT,
        { $1: account?.name ?? '' },
      )}
      {canSwap && (
        <Button
          slot='actions'
          kind='plain-faint'
          size='small'
          onClick={() =>
            history.push(
              makeSwapOrBridgeRoute({
                fromToken: usdc,
                fromAccount: account,
                toToken: makeNetworkAsset(network),
              }),
            )
          }
        >
          {getLocale(S.BRAVE_WALLET_SWAP)}
        </Button>
      )}
    </Alert>
  )
}
