// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// hooks
import {
  usePendingTransactions, //
} from '$wallet/common/hooks/use-pending-transaction'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { getAddressLabel } from '$wallet/utils/account-utils'
import {
  formatUsdc,
  getShieldExit,
  PRIVACY_POOLS_ADDRESS,
} from '$wallet/utils/shield_utils'

// components
import {
  ConfirmationInfoRow, //
} from '../confirmation_info_row/confirmation_info_row'
import { ConfirmationLayout } from '../confirmation_layout/confirmation_layout'
import { LoadingPanel } from '../loading_panel/loading_panel'

/** Confirms that a deposit returns from the private balance. */
export const ConfirmShieldExitPanel = () => {
  // hooks
  const { fromAccount, selectedPendingTransaction } = usePendingTransactions()

  // computed
  const amount =
    selectedPendingTransaction && getShieldExit(selectedPendingTransaction)

  if (!fromAccount || !amount) {
    return <LoadingPanel />
  }

  return (
    <ConfirmationLayout
      title={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_TAKE_BACK)}
      heading={formatUsdc(amount)}
      description={formatLocale(
        S.BRAVE_WALLET_PRIVATE_BALANCE_CONFIRM_TAKE_BACK_DESCRIPTION,
        { $1: fromAccount.name },
      )}
    >
      <ConfirmationInfoRow label={getLocale(S.BRAVE_WALLET_CONTRACT)}>
        {getAddressLabel(PRIVACY_POOLS_ADDRESS)}
      </ConfirmationInfoRow>
    </ConfirmationLayout>
  )
}
