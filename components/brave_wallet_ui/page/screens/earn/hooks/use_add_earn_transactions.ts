// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import type {
  EarnRequest, //
} from '$wallet/common/slices/endpoints/earn/earn_transactions'

// queries
import {
  useAddEarnTransactionsMutation, //
} from '$wallet/common/slices/api.slice'
import {
  APPROVAL_CLEANUP_ERROR, //
} from '$wallet/common/slices/endpoints/add_evm_transactions'

export const useAddEarnTransactions = () => {
  const [addEarnTransactions, { error, isError, isLoading }] =
    useAddEarnTransactionsMutation()

  /** Returns true if the user can confirm the transactions now. */
  const add = async (request: EarnRequest) => {
    try {
      await addEarnTransactions(request).unwrap()
      return true
    } catch {
      return false
    }
  }

  return {
    add,
    isError,
    isLoading,
    approvalCleanupFailed: error === APPROVAL_CLEANUP_ERROR,
  }
}
