// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { handleEndpointError } from '$wallet/utils/api-utils'

export const APPROVAL_CLEANUP_ERROR = 'Unable to cancel all deposit approvals'

class ApprovalCleanupError extends Error {}

export const handleAddTransactionsError = (endpoint: string, error: unknown) =>
  handleEndpointError(
    endpoint,
    error instanceof ApprovalCleanupError
      ? APPROVAL_CLEANUP_ERROR
      : 'Unable to add the transactions',
    error,
  )

/** Queue a call and any approvals it needs, in order, for confirmation. */
export async function addEvmTransactions(
  txService: BraveWallet.TxServiceRemote,
  transactions: BraveWallet.NewEvmTransactionParams[],
) {
  const added: Array<{ chainId: string; id: string }> = []
  try {
    for (const transaction of transactions) {
      const { errorMessage, success, txMetaId } =
        await txService.addUnapprovedEvmTransaction(transaction)
      if (!success) {
        throw new Error(errorMessage)
      }
      added.push({ chainId: transaction.chainId, id: txMetaId })
    }
  } catch (error) {
    // The browser rejects only still-unapproved requests. Try every ID even
    // if one approval has already changed state or the connection fails.
    const results = await Promise.allSettled(
      added.map(async ({ chainId, id }) =>
        txService.rejectTransaction(BraveWallet.CoinType.ETH, chainId, id),
      ),
    )
    if (
      results.some(
        (result) => result.status === 'rejected' || !result.value.status,
      )
    ) {
      throw new ApprovalCleanupError(APPROVAL_CLEANUP_ERROR)
    }
    throw error
  }
}
