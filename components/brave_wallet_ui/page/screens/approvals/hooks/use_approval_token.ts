// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'

// queries
import {
  useGetCombinedTokensListQuery, //
} from '$wallet/common/slices/api.slice.extra'
import { useGetTokenInfoQuery } from '$wallet/common/slices/api.slice'

// utils
import { TokenApproval } from '$wallet/utils/approval_utils'
import {
  findTokenByChainAndContractAddress, //
} from '$wallet/utils/asset-utils'

/** Returns the token of an approval, even if the user's list doesn't have it. */
export const useApprovalToken = ({
  accountId: { coin },
  chainId,
  tokenAddress,
}: TokenApproval) => {
  // queries
  const { data: tokens, isLoading } = useGetCombinedTokensListQuery()
  const knownToken = React.useMemo(
    () =>
      findTokenByChainAndContractAddress(tokenAddress, chainId, coin, tokens),
    [tokenAddress, chainId, coin, tokens],
  )
  const { data: tokenInfo } = useGetTokenInfoQuery(
    isLoading || knownToken
      ? skipToken
      : { coin, chainId, contractAddress: tokenAddress },
  )

  return knownToken ?? tokenInfo ?? undefined
}
