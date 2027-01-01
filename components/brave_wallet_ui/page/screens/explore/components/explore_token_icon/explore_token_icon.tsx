// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// queries
import { useGetNetworkQuery } from '$wallet/common/slices/api.slice'

// components
import { TokenIcon } from '$wallet/components/shared/token_icon/token_icon'

interface Props {
  token?: BraveWallet.BlockchainToken
}

/** Shows a token, and its network unless it's the coin of the network. */
export const ExploreTokenIcon = ({ token }: Props) => {
  const { data: network } = useGetNetworkQuery(
    token?.contractAddress ? token : skipToken,
  )

  return (
    <TokenIcon
      token={token}
      network={network}
    />
  )
}
