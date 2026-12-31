// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'

// utils
import getAPIProxy from '../../../../common/async/bridge'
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
  mockReceivedPayment, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// components
import { ReceivedPaymentItem } from './received_payment_item'

const renderItem = async (props: { hasPrice?: boolean }) => {
  const { hasPrice = true } = props
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockZecAccount],
      networks: [mockZecMainnetNetwork],
    },
  )
  if (!hasPrice) {
    getAPIProxy().assetRatioService.getPrice = async () => ({
      success: true,
      values: [],
    })
  }
  const onClick = jest.fn()
  const { container } = await act(async () =>
    render(
      <ReceivedPaymentItem
        payment={mockReceivedPayment}
        onClick={onClick}
      />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return { container, onClick }
}

describe('ReceivedPaymentItem', () => {
  it('shows the account and the whole amount', async () => {
    const { container, onClick } = await renderItem({})
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_TRANSACTION_RECEIVED} ${S.BRAVE_WALLET_SWAP_TO}${mockZecAccount.name}`,
    )
    expect(container).toHaveTextContent('ZcashZEC+0.12345678 ZEC$478.24')

    fireEvent.click(screen.getByText('+0.12345678 ZEC'))
    expect(onClick).toHaveBeenCalledWith(mockReceivedPayment)
  })

  it("doesn't call a payment worthless without a price", async () => {
    const { container } = await renderItem({ hasPrice: false })
    expect(container).toHaveTextContent('+0.12345678 ZEC')
    expect(container).not.toHaveTextContent('$')
  })
})
