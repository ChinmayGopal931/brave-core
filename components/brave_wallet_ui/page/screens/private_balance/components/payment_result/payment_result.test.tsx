// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render } from '@testing-library/react'

// components
import { PaymentResult, SentPayment } from './payment_result'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const renderResult = (payment: Partial<SentPayment>) =>
  render(
    <PaymentResult
      payment={{
        to: '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
        amount: '24500000',
        isConfirmed: true,
        ...payment,
      }}
      onClose={jest.fn()}
    />,
  ).container

describe('PaymentResult', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn()
  })

  it('shows a receipt', () => {
    const container = renderResult({})
    expect(container.querySelector('leo-alert')).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_SENT_TITLE} 24.5 USDC`,
    )
    expect(container.querySelectorAll('leo-alert')).toHaveLength(1)
    expect(container).toHaveTextContent(
      [
        `${S.BRAVE_WALLET_FROM}Privacy Pools`,
        `${S.BRAVE_WALLET_SWAP_TO}0x5aAe***eAed`,
        `${S.BRAVE_WALLET_SWAP_FROM}24.5 USDC`,
      ].join(''),
    )
  })

  it('repeats the warning of a payment', () => {
    const warning = S.BRAVE_WALLET_PRIVATE_BALANCE_OWN_ACCOUNT_WARNING
    expect(renderResult({ warning })).toHaveTextContent(warning)
  })

  it("doesn't call an unconfirmed payment sent", () => {
    const container = renderResult({ isConfirmed: false })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_UNCONFIRMED_PAYMENT_ERROR,
    )
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_SENT_TITLE,
    )
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })
})
