// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// queries
import { useGetNetworkQuery } from '$wallet/common/slices/api.slice'
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'

// hooks
import {
  useBalancesFetcher, //
} from '$wallet/common/hooks/use-balances-fetcher'

// utils
import { getRichestAccount } from '$wallet/utils/balance-utils'

/** Finds the account that has the most of a token. */
export const useRichestAccount = (token?: BraveWallet.BlockchainToken) => {
  // queries
  const { accounts } = useAccountsQuery()
  const { data: network } = useGetNetworkQuery(token ?? skipToken)
  const { data: balances } = useBalancesFetcher(
    network ? { accounts, networks: [network] } : skipToken,
  )

  return getRichestAccount(
    accounts.filter(({ accountId }) => accountId.coin === token?.coin),
    token,
    balances,
  )
}
