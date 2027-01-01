// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// hooks
import {
  useAddEarnTransactions, //
} from '../../hooks/use_add_earn_transactions'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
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
import { createMockEarnBalance } from '$wallet/stories/mock-data/mock-earn'

// components
import { WithdrawForm } from './withdraw_form'

jest.mock('../../hooks/use_add_earn_transactions')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const add = jest.fn()

const makeForm = (
  deposited: string,
  overrides?: Partial<React.ComponentProps<typeof WithdrawForm>>,
) => (
  <MemoryRouter>
    <WithdrawForm
      option={getEarnOption('usdc')}
      rate={{ isOpen: true }}
      balances={[createMockEarnBalance('usdc', { deposited })]}
      pendingAccounts={new Set<string>()}
      {...overrides}
    />
  </MemoryRouter>
)

const renderForm = (...args: Parameters<typeof makeForm>) =>
  render(
    makeForm(...args),
    renderComponentOptionsWithMockStore(
      createMockStore({}, { accountInfos: [mockAccount, mockEthAccount] }),
    ),
  )

const getError = () => document.querySelector('[slot="errors"]')

describe('WithdrawForm', () => {
  beforeEach(() => {
    add.mockResolvedValue(true)
    jest.mocked(useAddEarnTransactions).mockReturnValue({
      add,
      approvalCleanupFailed: false,
      isError: false,
      isLoading: false,
    })
  })

  it('takes out an exact amount', async () => {
    renderForm('5000000')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '2.5')
    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 2.5 USDC`)
    expect(add).toHaveBeenCalledWith({
      type: 'withdraw',
      optionId: 'usdc',
      accountId: mockAccount.accountId,
      amount: '2500000',
    })
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('')
    expect(
      screen.queryByText(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR),
    ).not.toBeInTheDocument()
  })

  it('takes out everything, also what the deposit earns until then', async () => {
    const { rerender } = renderForm('5000000')
    await clickButton(S.BRAVE_WALLET_EARN_EVERYTHING)
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('5')

    await act(async () => rerender(makeForm('5000001')))
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('5.000001')

    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 5 USDC`)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ amount: undefined }),
    )
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('')
  })

  it('takes out no more than what the user types after that', async () => {
    renderForm('5000000')
    await clickButton(S.BRAVE_WALLET_EARN_EVERYTHING)
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '2')
    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 2 USDC`)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ amount: '2000000' }),
    )
  })

  // Without an amount, a request would take out everything.
  it.each(['', '0', '1,5'])('takes out nothing for "%s"', async (text) => {
    renderForm('5000000')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, text)
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} USDC`),
    ).toBeDisabled()
  })

  it('takes the coins of the chosen account', async () => {
    renderForm('5000000', {
      balances: [
        createMockEarnBalance('usdc', { deposited: '5000000' }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          deposited: '7000000',
        }),
      ],
    })
    const account = await screen.findByText(`${mockEthAccount.name} (7 USDC)`)
    await act(async () => account.click())
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '6')
    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 6 USDC`)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: mockEthAccount.accountId,
        amount: '6000000',
      }),
    )
  })

  it('never changes the account because a balance is missing', async () => {
    const { rerender } = renderForm('5000000')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '2')
    const otherBalance = createMockEarnBalance('usdc', {
      accountId: mockEthAccount.accountId,
      deposited: '7000000',
    })
    await act(async () => rerender(makeForm('', { balances: [otherBalance] })))
    expect(getError()).toBeEmptyDOMElement()
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 2 USDC`),
    ).toBeDisabled()
  })

  it("can't take out more than there is", async () => {
    renderForm('5000000')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '5.1')
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_DEPOSITED_AMOUNT} 5 USDC`),
    ).toBeInTheDocument()
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 5.1 USDC`),
    ).toBeDisabled()
  })

  it("can't take out more than the place can pay now", async () => {
    renderForm('5000000', { rate: { isOpen: true, cash: '3000000' } })
    await clickButton(S.BRAVE_WALLET_EARN_EVERYTHING)
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_CASH_LIMIT} 3 USDC`),
    ).toBeInTheDocument()
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 5 USDC`),
    ).toBeDisabled()

    await typeText(S.BRAVE_WALLET_SWAP_FROM, '3')
    expect(getError()).toBeEmptyDOMElement()
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 3 USDC`),
    ).toBeEnabled()
  })

  it('waits until the network confirmed the last change', async () => {
    renderForm('5000000', {
      pendingAccounts: new Set([mockAccount.accountId.uniqueKey]),
    })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '2')
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 2 USDC`),
    ).toBeDisabled()
  })

  it('keeps the amount if it added no transaction', async () => {
    add.mockResolvedValue(false)
    jest.mocked(useAddEarnTransactions).mockReturnValue({
      add,
      approvalCleanupFailed: false,
      isError: true,
      isLoading: false,
    })
    renderForm('5000000')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '2')
    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 2 USDC`)
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('2')
    expect(
      screen.getByText(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR),
    ).toBeInTheDocument()
  })
})
