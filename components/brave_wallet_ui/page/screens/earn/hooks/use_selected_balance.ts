// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import type { EarnBalance } from '$wallet/utils/earn_balance_utils'

// utils
import { findAccountByUniqueKey } from '$wallet/utils/account-utils'

/**
 * Starts with the first balance. After that, only the user changes the account,
 * even if its balance is missing for a while.
 */
export const useSelectedBalance = (balances: EarnBalance[]) => {
  const [accountKey, setAccountKey] = React.useState<string>()

  if (!accountKey && balances.length) {
    setAccountKey(balances[0].accountId.uniqueKey)
  }

  const selected: EarnBalance | undefined = findAccountByUniqueKey(
    balances,
    accountKey,
  )
  return [selected, setAccountKey] as const
}
