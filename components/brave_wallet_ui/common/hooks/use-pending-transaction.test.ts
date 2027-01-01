// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import { useSelectedPendingTransaction } from './use-pending-transaction'

// utils
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockedErc20ApprovalTransaction,
  mockTransactionInfo,
} from '$wallet/stories/mock-data/mock-transaction-info'

const deposit = {
  ...mockTransactionInfo,
  id: 'deposit',
  createdTime: { msec: 2000 },
}
const approval = {
  ...mockedErc20ApprovalTransaction,
  id: 'approval',
  createdTime: { msec: 1000 },
}
const confirmed = {
  ...mockTransactionInfo,
  id: 'confirmed',
  createdTime: { msec: 500 },
  txStatus: BraveWallet.TransactionStatus.Confirmed,
}

describe('useSelectedPendingTransaction', () => {
  it.each([
    ['nothing was selected', undefined],
    ['the selected one is confirmed', confirmed.id],
  ])(
    'selects the oldest one if %s',
    async (_, selectedPendingTransactionId) => {
      const store = createMockStore(
        { uiStateOverride: { selectedPendingTransactionId } },
        {
          transactionInfos: [deposit, approval, confirmed].map(
            deserializeTransaction,
          ),
        },
      )
      const { result } = renderHook(
        () => useSelectedPendingTransaction(),
        renderHookOptionsWithMockStore(store),
      )
      await waitFor(() =>
        expect(result.current.selectedPendingTransaction?.id).toBe(approval.id),
      )
    },
  )
})
