// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// queries
import {
  useRenewShieldedAddressMutation, //
} from '$wallet/common/slices/api.slice'

/**
 * Gets a new address when a shielded account is shown, so that the people who
 * pay to it can't link their payments to each other. Earlier addresses keep
 * working.
 */
export const useNewShieldedAddress = (
  accountId: BraveWallet.AccountId | undefined,
) => {
  // mutations
  const [renewShieldedAddress, { data, isError, originalArgs, reset }] =
    useRenewShieldedAddressMutation()

  // computed
  const isRenewed =
    !!accountId && originalArgs?.uniqueKey === accountId.uniqueKey

  // methods
  const renewAddress = React.useCallback(() => {
    if (accountId) {
      renewShieldedAddress(accountId)
    }
  }, [accountId, renewShieldedAddress])

  // effects
  React.useEffect(() => {
    if (!accountId && originalArgs) {
      reset()
    } else if (!isRenewed) {
      renewAddress()
    }
  }, [accountId, isRenewed, originalArgs, renewAddress, reset])

  return {
    accountInfo: isRenewed ? data : undefined,
    isError: isRenewed && isError,
    renewAddress,
  }
}
