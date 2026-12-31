// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// types
import { ReceivedPayment, TransactionInfo } from '$wallet/constants/types'

// utils
import getAPIProxy from '../../../../common/async/bridge'
import { clickButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockZecAccount,
  mockZecMainnetNetwork,
} from '$wallet/common/constants/mocks'
import {
  mockReceivedPayment,
  mockZecSendTransaction,
} from '$wallet/stories/mock-data/mock-transaction-info'

// components
import { ActivityDetailsModal } from './activity_details_modal'

const renderModal = async (
  transaction: TransactionInfo | ReceivedPayment,
  ...replies: Array<{ memos: string[]; errorMessage: string | null }>
) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockZecAccount],
      networks: [mockZecMainnetNetwork],
    },
  )
  const getReceivedMemos = jest.fn()
  replies.forEach((reply) => getReceivedMemos.mockResolvedValueOnce(reply))
  getAPIProxy().zcashWalletService.getReceivedMemos = getReceivedMemos
  const makeElement = (transaction: TransactionInfo | ReceivedPayment) => (
    <ActivityDetailsModal
      transaction={transaction}
      onClose={() => {}}
    />
  )
  const { container, rerender } = await act(async () =>
    render(
      makeElement(transaction),
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return {
    container,
    getReceivedMemos,
    show: (transaction: TransactionInfo | ReceivedPayment) =>
      act(async () => rerender(makeElement(transaction))),
  }
}

describe('ActivityDetailsModal', () => {
  it('asks the server for the memo only after a click', async () => {
    const memo = 'First line\nhttps://example.com <b>'
    const { container, getReceivedMemos } = await renderModal(
      mockReceivedPayment,
      { memos: [memo], errorMessage: null },
    )
    expect(container).toHaveTextContent('+0.12345678 ZEC')
    expect(container).toHaveTextContent(mockReceivedPayment.txHash)
    expect(container).toHaveTextContent(mockZecAccount.name)
    expect(container).toHaveTextContent(S.BRAVE_WALLET_SHOW_MEMO_DESCRIPTION)
    expect(getReceivedMemos).not.toHaveBeenCalled()

    await clickButton(S.BRAVE_WALLET_SHOW_MEMO)
    expect(getReceivedMemos).toHaveBeenCalledTimes(1)
    expect(getReceivedMemos).toHaveBeenCalledWith(
      mockReceivedPayment.toAccountId,
      mockReceivedPayment.txHash,
    )
    expect(
      screen.getByText(
        (_, element) =>
          element?.innerHTML === 'First line\nhttps://example.com &lt;b&gt;',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(S.BRAVE_WALLET_SHOW_MEMO)).toBeNull()
  })

  it('says that a payment has no memo', async () => {
    await renderModal(mockReceivedPayment, { memos: [], errorMessage: null })
    await clickButton(S.BRAVE_WALLET_SHOW_MEMO)
    expect(screen.getByText(S.BRAVE_WALLET_NO_TEXT_MEMO)).toBeInTheDocument()
  })

  it('can try again after an error', async () => {
    await renderModal(
      mockReceivedPayment,
      { memos: [], errorMessage: 'error' },
      { memos: ['Rent'], errorMessage: null },
    )
    await clickButton(S.BRAVE_WALLET_SHOW_MEMO)
    expect(screen.getByText(S.BRAVE_WALLET_MEMO_LOAD_ERROR)).toBeInTheDocument()
    expect(screen.queryByText(S.BRAVE_WALLET_NO_TEXT_MEMO)).toBeNull()

    await clickButton(S.BRAVE_WALLET_SHOW_MEMO)
    expect(screen.getByText('Rent')).toBeInTheDocument()
    expect(screen.queryByText(S.BRAVE_WALLET_MEMO_LOAD_ERROR)).toBeNull()
  })

  it("doesn't show the memo of one payment with another", async () => {
    const { show } = await renderModal(mockReceivedPayment, {
      memos: ['Rent'],
      errorMessage: null,
    })
    await clickButton(S.BRAVE_WALLET_SHOW_MEMO)
    expect(screen.getByText('Rent')).toBeInTheDocument()

    await show({ ...mockReceivedPayment, id: 'received-payment-2' })
    expect(screen.queryByText('Rent')).toBeNull()
    expect(screen.getByText(S.BRAVE_WALLET_SHOW_MEMO)).toBeInTheDocument()
  })

  it('shows a transaction that was sent', async () => {
    const { container } = await renderModal(mockZecSendTransaction)
    expect(container).toHaveTextContent(mockZecSendTransaction.txHash)
    expect(container).toHaveTextContent(S.BRAVE_WALLET_TRANSACTION_SENT)
    expect(screen.queryByText(S.BRAVE_WALLET_SHOW_MEMO)).toBeNull()
  })
})
