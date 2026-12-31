// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render } from '@testing-library/react'

// Types
import type { SerializableTransactionInfo } from '$wallet/constants/types'

// Utils
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import { clickButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  mockEthSendTransaction,
  mockTransactionInfo,
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { TransactionSubmittedOrSigned } from './submitted_or_signed'

const renderPage = async (waiting: SerializableTransactionInfo[]) => {
  const onClose = jest.fn()
  const onClickViewInActivity = jest.fn()
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount],
      transactionInfos: waiting.map(deserializeTransaction),
    },
  )
  await act(async () =>
    render(
      <TransactionSubmittedOrSigned
        transaction={mockEthSendTransaction}
        onClose={onClose}
        onShowCancelTransaction={jest.fn()}
        onClickViewInActivity={onClickViewInActivity}
      />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return { onClose, onClickViewInActivity }
}

describe('TransactionSubmittedOrSigned', () => {
  it('goes on if another transaction waits for an answer', async () => {
    const { onClose, onClickViewInActivity } = await renderPage([
      mockTransactionInfo,
    ])
    await clickButton(S.BRAVE_WALLET_BUTTON_NEXT)
    expect(onClose).toHaveBeenCalled()
    expect(onClickViewInActivity).not.toHaveBeenCalled()
  })

  it('leads to the activity if nothing waits', async () => {
    const { onClose, onClickViewInActivity } = await renderPage([])
    await clickButton(S.BRAVE_WALLET_VIEW_IN_ACTIVITY)
    expect(onClickViewInActivity).toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })
})
