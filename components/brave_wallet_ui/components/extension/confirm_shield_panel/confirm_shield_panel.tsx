// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Constants
import { PrivacyPoolsName } from '$wallet/common/constants/registry'

// Hooks
import {
  usePendingTransactions, //
} from '$wallet/common/hooks/use-pending-transaction'
import {
  useShieldedBalance, //
} from '$wallet/common/hooks/use_shielded_balance'

// Utils
import { formatLocale, getLocale } from '$web-common/locale'
import {
  formatUsdc,
  getShieldDeposit,
  PRIVACY_POOLS,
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
  const pools =
    selectedPendingTransaction
    && PRIVACY_POOLS[selectedPendingTransaction.chainId]

  if (!fromAccount || !deposit || !pools) {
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
        tokenAddress: pools.usdc,
        amount: deposit,
      }}
    >
      <ConfirmationInfoRow label={getLocale(S.BRAVE_WALLET_CONTRACT)}>
        {PrivacyPoolsName}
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
