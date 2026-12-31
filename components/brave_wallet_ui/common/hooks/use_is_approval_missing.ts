// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'

// queries
import {
  useGetERC20AllowanceQuery,
  useGetTransactionsQuery,
} from '../slices/api.slice'
import { defaultQuerySubscriptionOptions } from '../slices/constants'

// utils
import Amount from '$wallet/utils/amount'
import {
  getTransactionApprovalTargetAddress,
  getTransactionInteractionAddress,
  getTransactionToAddress,
  isTransactionInProgress,
} from '$wallet/utils/tx-utils'

/** The tokens that a contract takes from an account. */
export interface TokenSpending {
  tokenAddress: string
  amount: string
}

/**
 * Tells if a transaction would fail because its contract may not take the
 * tokens. Its approval comes first, but the user can change or reject it.
 */
export const useIsApprovalMissing = (
  transaction: SerializableTransactionInfo | undefined,
  spending: TokenSpending | undefined,
) => {
  // computed
  const spenderAddress =
    transaction && getTransactionInteractionAddress(transaction)

  // queries
  const { currentData: allowance } = useGetERC20AllowanceQuery(
    transaction && spenderAddress && spending
      ? {
          contractAddress: spending.tokenAddress,
          ownerAddress: transaction.fromAccountId.address,
          spenderAddress,
          chainId: transaction.chainId,
        }
      : skipToken,
    defaultQuerySubscriptionOptions,
  )
  const { data: transactions = [] } = useGetTransactionsQuery(
    transaction && spending
      ? {
          accountId: transaction.fromAccountId,
          chainId: transaction.chainId,
          coinType: transaction.fromAccountId.coin,
        }
      : skipToken,
  )

  if (
    !spenderAddress
    || !spending
    || !allowance
    || new Amount(allowance).gte(spending.amount)
  ) {
    return false
  }
  // The allowance doesn't have the newest approval yet.
  return !transactions.some(
    (tx) =>
      (isTransactionInProgress(tx)
        || (tx.txStatus === BraveWallet.TransactionStatus.Confirmed
          && tx.confirmedTime.msec > transaction.createdTime.msec))
      && getTransactionToAddress(tx).toLowerCase()
        === spending.tokenAddress.toLowerCase()
      && getTransactionApprovalTargetAddress(tx).toLowerCase()
        === spenderAddress.toLowerCase()
      && new Amount(tx.txArgs[1]).gte(spending.amount),
  )
}
