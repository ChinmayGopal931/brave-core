// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  getWalletShieldHandler, //
} from '$wallet/common/hooks/use_shielded_balance'

// utils
import { getAPIProxy } from '../../../../../common/async/bridge'
import {
  clickButton,
  getButton,
  getInput,
  typeText,
} from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount, mockEthAccount } from '$wallet/common/constants/mocks'
import {
  mockShieldedBalance, //
} from '$wallet/stories/mock-data/mock-shielded-balance'

// components
import { SendForm } from './send_form'

jest.mock('$wallet/common/hooks/use_shielded_balance')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const RECEIVER = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'
const OTHER_RECEIVER = '0x2222222222222222222222222222222222222222'

const renderForm = ({
  balance = mockShieldedBalance,
  receiver = RECEIVER,
} = {}) => {
  const handler = {
    preparePayment: jest
      .fn()
      .mockResolvedValue({ payment: { receives: '24500000', fee: '500000' } }),
    sendPayment: jest.fn().mockResolvedValue({ success: true }),
  }
  jest
    .mocked(getWalletShieldHandler)
    .mockReturnValue(
      handler as unknown as BraveWallet.WalletShieldHandlerRemote,
    )
  const store = createMockStore({}, { accountInfos: [mockAccount] })
  const { keyringService } = getAPIProxy()
  keyringService.getHiddenAccounts = async () => ({
    accounts: [mockEthAccount],
  })
  // The browser returns nothing for an address with a typo.
  keyringService.getChecksumEthAddress = jest.fn(async (address) => ({
    checksumAddress: [receiver, receiver.toLowerCase()].includes(address)
      ? receiver
      : null,
  }))
  const onSent = jest.fn()
  const { container } = render(
    <SendForm
      balance={balance}
      onSent={onSent}
    />,
    renderComponentOptionsWithMockStore(store),
  )
  return { container, handler, onSent }
}

const enterPayment = async (to: string, amount: string) => {
  await typeText(S.BRAVE_WALLET_SWAP_TO, to)
  await typeText(S.BRAVE_WALLET_SWAP_FROM, amount)
}

const preparePayment = async () => {
  await enterPayment(RECEIVER, '25')
  await clickButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)
}

const getSendButtonText = (amount: string) =>
  `${S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_AMOUNT} ${amount} USDC`

describe('SendForm', () => {
  it('shows what others can see of a payment', async () => {
    const { container, handler, onSent } = renderForm()
    await preparePayment()
    expect(handler.preparePayment).toHaveBeenCalledWith(RECEIVER, '25000000')
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_RECEIVED_AMOUNT}24.5 USDC`,
    )
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_PAYMENT_FEE}0.5 USDC`,
    )
    expect(container.querySelector('leo-alert')).toBeNull()

    await clickButton(getSendButtonText('25'))
    expect(handler.sendPayment).toHaveBeenCalledTimes(1)
    expect(onSent).toHaveBeenCalledTimes(1)
    expect(container.querySelector('leo-alert')).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_SENT_TITLE} 24.5 USDC`,
    )
    expect(container.querySelectorAll('leo-alert')).toHaveLength(1)
    expect(container).toHaveTextContent(
      [
        `${S.BRAVE_WALLET_FROM}Privacy Pools`,
        `${S.BRAVE_WALLET_SWAP_TO}0x5aAe***eAed`,
        `${S.BRAVE_WALLET_SWAP_FROM}24.5 USDC`,
        `${S.BRAVE_WALLET_PRIVATE_BALANCE_YOUR_ACCOUNT}${S.BRAVE_WALLET_PRIVATE_BALANCE_NOT_SHOWN}`,
      ].join(''),
    )
  })

  it.each([
    [
      'to an own account',
      mockAccount.address,
      '25',
      S.BRAVE_WALLET_PRIVATE_BALANCE_OWN_ACCOUNT_WARNING,
    ],
    [
      'to a hidden account',
      mockEthAccount.address,
      '25',
      S.BRAVE_WALLET_PRIVATE_BALANCE_OWN_ACCOUNT_WARNING,
    ],
    [
      'of a whole deposit',
      RECEIVER,
      '99.5',
      S.BRAVE_WALLET_PRIVATE_BALANCE_SAME_AMOUNT_WARNING,
    ],
  ])(
    "warns before a payment %s and doesn't call it hidden",
    async (_, to, amount, warning) => {
      const { container } = renderForm({ receiver: to })
      await enterPayment(to, amount)
      expect(container).toHaveTextContent(warning)

      await clickButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)
      await clickButton(getSendButtonText(amount))
      expect(container).toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_SENT_TITLE,
      )
      expect(container).toHaveTextContent(warning)
      expect(container).not.toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_NOT_SHOWN,
      )
    },
  )

  it('starts with an empty form after a payment', async () => {
    renderForm()
    await preparePayment()
    await clickButton(getSendButtonText('25'))
    await clickButton(S.BRAVE_WALLET_BUTTON_DONE)
    expect(getInput(S.BRAVE_WALLET_SWAP_TO)).toHaveValue('')
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('')
    expect(
      screen.getByText(S.BRAVE_WALLET_NOT_VALID_ETH_ADDRESS).assignedSlot,
    ).toBeNull()
    expect(getButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)).toBeDisabled()
  })

  it.each([
    ['receiver', S.BRAVE_WALLET_SWAP_TO],
    ['amount', S.BRAVE_WALLET_SWAP_FROM],
  ])('takes no payment without the %s', async (_, field) => {
    renderForm()
    await enterPayment(RECEIVER, '25')
    await typeText(field, '')
    expect(getButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)).toBeDisabled()
  })

  it('sends a payment once, even if the user clicks twice', async () => {
    const { handler } = renderForm()
    handler.sendPayment.mockReturnValue(new Promise(() => {}))
    await preparePayment()
    await clickButton(getSendButtonText('25'))
    await clickButton(getSendButtonText('25'))
    expect(handler.sendPayment).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['receiver', S.BRAVE_WALLET_SWAP_TO, OTHER_RECEIVER],
    ['amount', S.BRAVE_WALLET_SWAP_FROM, '30'],
  ])('asks for a new price if the %s changes', async (_, field, value) => {
    const { container, handler } = renderForm()
    await preparePayment()
    await typeText(field, value)
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_AMOUNT,
    )

    await clickButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)
    expect(handler.preparePayment).toHaveBeenCalledTimes(2)
    expect(handler.sendPayment).not.toHaveBeenCalled()
  })

  it.each([
    ['refuses the payment', async () => ({ payment: null })],
    ['is offline', () => Promise.reject(new Error('offline'))],
  ])('shows an error if the service %s', async (_, answer) => {
    const { container, handler } = renderForm()
    handler.preparePayment.mockImplementation(answer)
    await preparePayment()
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_PAYMENT_ERROR,
    )
    expect(getButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)).toBeEnabled()
  })

  it.each([
    ['does not confirm it', async () => ({ success: false })],
    ['is offline', () => Promise.reject(new Error('offline'))],
  ])(
    'warns that a sent payment can still arrive if the service %s',
    async (_, answer) => {
      const { container, handler, onSent } = renderForm()
      handler.sendPayment.mockImplementation(answer)
      await preparePayment()
      await clickButton(getSendButtonText('25'))
      expect(onSent).not.toHaveBeenCalled()
      expect(container).toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_UNCONFIRMED_PAYMENT_ERROR,
      )
      expect(container).toHaveTextContent(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)
    },
  )

  it('takes no payment above the largest deposit', async () => {
    const { container } = renderForm()
    await enterPayment(RECEIVER, '99.5')
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_MAX_PAYMENT_ERROR,
    )
    expect(getButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)).toBeEnabled()

    await typeText(S.BRAVE_WALLET_SWAP_FROM, '99.500001')
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_MAX_PAYMENT_ERROR} 99.5 USDC`,
    )
    expect(getButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)).toBeDisabled()
  })

  it('shows the largest payment without rounding', async () => {
    const notes = [{ ...mockShieldedBalance.notes[0], value: '33163350' }]
    const { container } = renderForm({
      balance: { ...mockShieldedBalance, notes },
    })
    await enterPayment(RECEIVER, '50')
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_MAX_PAYMENT_ERROR} 33.16335 USDC`,
    )
  })

  it("warns about an address that can't be checked", async () => {
    const { container } = renderForm()
    await enterPayment(RECEIVER.toLowerCase(), '25')
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_MISSING_CHECKSUM_DESCRIPTION,
    )
    expect(getButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)).toBeEnabled()
  })

  it.each([
    [
      'a typing error',
      RECEIVER.replace('5aA', '5AA'),
      S.BRAVE_WALLET_INVALID_CHECKSUM_DESCRIPTION,
    ],
    [
      'a missing character',
      RECEIVER.slice(0, -1),
      S.BRAVE_WALLET_NOT_VALID_ETH_ADDRESS,
    ],
  ])('takes no address with %s', async (_, to, error) => {
    renderForm()
    await enterPayment(RECEIVER, '25')
    expect(getButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)).toBeEnabled()

    await typeText(S.BRAVE_WALLET_SWAP_TO, to)
    // The error is always there. The field shows it by giving it a slot.
    expect(screen.getByText(error).assignedSlot).not.toBeNull()
    expect(getButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)).toBeDisabled()
  })

  it('asks for a new price if the old one has expired', async () => {
    jest.useFakeTimers()
    const { container } = renderForm()
    await preparePayment()
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_AMOUNT,
    )
    act(() => jest.advanceTimersByTime(60_000))
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_AMOUNT,
    )
    expect(container).toHaveTextContent(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)
    jest.useRealTimers()
  })
})
