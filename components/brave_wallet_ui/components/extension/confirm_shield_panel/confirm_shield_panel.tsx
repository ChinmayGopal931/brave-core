// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Constants
import { MAINNET_USDC_CONTRACT_ADDRESS } from '$wallet/common/constants/magics'

// Hooks
import {
  usePendingTransactions, //
} from '$wallet/common/hooks/use-pending-transaction'
import {
  useShieldedBalance, //
} from '$wallet/common/hooks/use_shielded_balance'

// Utils
import { formatLocale, getLocale } from '$web-common/locale'
import { getAddressLabel } from '$wallet/utils/account-utils'
import {
  formatUsdc,
  getShieldDeposit,
  PRIVACY_POOLS_ADDRESS,
  splitShieldAmount,
} from '$wallet/utils/shield_utils'

// Components
import {
  ConfirmationInfoRow, //
} from '../confirmation_info_row/confirmation_info_row'
import { ConfirmationLayout } from '../confirmation_layout/confirmation_layout'
import { LoadingPanel } from '../loading_panel/loading_panel'
import { LoadingSkeleton } from '$wallet/components/shared/loading-skeleton'

/** Confirms that USDC moves to the private balance. */
export const ConfirmShieldPanel = () => {
  // Hooks
  const { fromAccount, selectedPendingTransaction } = usePendingTransactions()
  const { balance } = useShieldedBalance(false)

  // Computed
  const deposit =
    selectedPendingTransaction && getShieldDeposit(selectedPendingTransaction)

  if (!fromAccount || !deposit) {
    return <LoadingPanel />
  }

  const amounts = balance && splitShieldAmount(deposit, balance.depositFeeBps)
  const amountPlaceholder = (
    <LoadingSkeleton
      width={64}
      inline
    />
  )

  return (
    <ConfirmationLayout
      title={formatLocale(S.BRAVE_WALLET_TRANSACTION_INTENT_SHIELD, {
        $1: 'USDC',
      })}
      heading={formatUsdc(deposit)}
      description={formatLocale(
        S.BRAVE_WALLET_PRIVATE_BALANCE_CONFIRM_DESCRIPTION,
        { $1: fromAccount.name },
      )}
      spending={{
        tokenAddress: MAINNET_USDC_CONTRACT_ADDRESS,
        amount: deposit,
      }}
    >
      <ConfirmationInfoRow label={getLocale(S.BRAVE_WALLET_CONTRACT)}>
        {getAddressLabel(PRIVACY_POOLS_ADDRESS)}
      </ConfirmationInfoRow>
      <ConfirmationInfoRow
        label={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_POOL_FEE)}
      >
        {amounts ? formatUsdc(amounts.fee) : amountPlaceholder}
      </ConfirmationInfoRow>
      <ConfirmationInfoRow
        label={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_ADDED_AMOUNT)}
      >
        {amounts ? formatUsdc(amounts.rest) : amountPlaceholder}
      </ConfirmationInfoRow>
    </ConfirmationLayout>
  )
}
