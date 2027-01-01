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
  getTransactionNonce,
} from '$wallet/utils/tx-utils'

const APPROVAL_QUERY_OPTIONS = {
  ...defaultQuerySubscriptionOptions,
  refetchOnMountOrArgChange: true,
}

/** The tokens that a contract takes from an account. */
export interface TokenSpending {
  tokenAddress: string
  amount: string
}

export type ApprovalStatus = 'checking' | 'unavailable' | 'missing' | 'ready'

// A pending approval can lower an existing allowance too. Only rely on it
// if it is the only submission that can run before the deposit.
const hasSufficientApproval = (
  transactions: SerializableTransactionInfo[],
  deposit: SerializableTransactionInfo,
  spender: string,
  spending: TokenSpending,
  allowance: string,
) => {
  const depositNonce = getTransactionNonce(deposit)
  const submitted = transactions.filter((tx) => {
    if (
      tx.txStatus !== BraveWallet.TransactionStatus.Submitted
      || tx.fromAccountId.uniqueKey !== deposit.fromAccountId.uniqueKey
      || tx.chainId !== deposit.chainId
    ) {
      return false
    }
    const nonce = getTransactionNonce(tx)
    return !depositNonce || !nonce || new Amount(nonce).lt(depositNonce)
  })
  const approval = submitted.find(
    (tx) =>
      getTransactionApprovalTargetAddress(tx)?.toLowerCase()
        === spender.toLowerCase()
      && getTransactionInteractionAddress(tx).toLowerCase()
        === spending.tokenAddress.toLowerCase(),
  )
  if (!approval) {
    // A submitted call to this spender may consume the allowance before
    // this deposit. Wait for its receipt and a fresh allowance in that case.
    return (
      !submitted.some(
        (tx) =>
          getTransactionInteractionAddress(tx).toLowerCase()
          === spender.toLowerCase(),
      ) && new Amount(allowance).gte(spending.amount)
    )
  }

  // When the deposit has no nonce yet, the wallet can fill a gap before
  // the approval. Only count it early if both nonces establish the order.
  const nonce = getTransactionNonce(approval)
  return (
    submitted.length === 1
    && !!nonce
    && !!depositNonce
    && new Amount(nonce).plus(1).eq(depositNonce)
    && new Amount(approval.txArgs[1]).gte(spending.amount)
  )
}

export const useApprovalStatus = (
  transaction: SerializableTransactionInfo | undefined,
  spending: TokenSpending | undefined,
): ApprovalStatus => {
  // computed
  const spenderAddress =
    transaction && getTransactionInteractionAddress(transaction)

  // queries
  const allowance = useGetERC20AllowanceQuery(
    transaction && spenderAddress && spending
      ? {
          contractAddress: spending.tokenAddress,
          ownerAddress: transaction.fromAccountId.address,
          spenderAddress,
          chainId: transaction.chainId,
        }
      : skipToken,
    APPROVAL_QUERY_OPTIONS,
  )
  const transactions = useGetTransactionsQuery(
    transaction && spending
      ? {
          accountId: transaction.fromAccountId,
          chainId: transaction.chainId,
          coinType: transaction.fromAccountId.coin,
        }
      : skipToken,
    APPROVAL_QUERY_OPTIONS,
  )

  if (!spending) {
    return 'ready'
  }
  if (
    !transaction
    || !spenderAddress
    || allowance.isError
    || transactions.isError
  ) {
    return 'unavailable'
  }
  if (allowance.isFetching || transactions.isFetching) {
    return 'checking'
  }
  if (!allowance.currentData || !transactions.currentData) {
    return 'unavailable'
  }
  return hasSufficientApproval(
    transactions.currentData,
    transaction,
    spenderAddress,
    spending,
    allowance.currentData,
  )
    ? 'ready'
    : 'missing'
}
