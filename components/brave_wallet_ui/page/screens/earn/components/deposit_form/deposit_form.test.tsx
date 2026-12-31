// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// types
import type { EarnRate } from '$wallet/utils/earn_rate_utils'

// hooks
import { useEarnTokens } from '$wallet/common/hooks/use_earn'
import {
  useAddEarnTransactions, //
} from '../../hooks/use_add_earn_transactions'

// options
import { EarnOptionId, getEarnOption } from '$wallet/options/earn_options'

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
import {
  mockAccount,
  mockEthAccount,
  mockSolanaAccount,
} from '$wallet/common/constants/mocks'
import {
  mockDaiToken,
  mockUSDCoin,
} from '$wallet/stories/mock-data/mock-asset-options'
import {
  createMockEarnBalance,
  mockStaking,
} from '$wallet/stories/mock-data/mock-earn'
import {
  mockValidatorAddress, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// components
import { DepositForm } from './deposit_form'

jest.mock('$wallet/common/hooks/use_earn')
jest.mock('../../hooks/use_add_earn_transactions')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const STAKING_RATE: EarnRate = {
  perYear: 0.04,
  isOpen: true,
  staking: mockStaking,
}

const add = jest.fn()

const renderForm = async (
  optionId: EarnOptionId,
  rate: EarnRate,
  available: string,
  overrides?: Partial<React.ComponentProps<typeof DepositForm>>,
  accountInfos = [mockAccount, mockEthAccount, mockSolanaAccount],
) => {
  const balances = [createMockEarnBalance(optionId, { available })]
  await act(async () =>
    render(
      <MemoryRouter>
        <DepositForm
          option={getEarnOption(optionId)}
          rate={rate}
          validatorChoice={{
            choices: rate.staking?.validators ?? [],
            selected: rate.staking?.validators[0],
            select: jest.fn(),
          }}
          balances={balances}
          allBalances={[
            createMockEarnBalance('eth', { available: '1000000000000000000' }),
            ...balances,
          ]}
          isLoading={false}
          pendingAccounts={new Set<string>()}
          {...overrides}
        />
      </MemoryRouter>,
      renderComponentOptionsWithMockStore(
        createMockStore({}, { accountInfos }),
      ),
    ),
  )
}

const getError = () => document.querySelector('[slot="errors"]')

describe('DepositForm', () => {
  beforeEach(() => {
    add.mockResolvedValue(true)
    jest.mocked(useAddEarnTransactions).mockReturnValue({
      add,
      approvalCleanupFailed: false,
      isError: false,
      isLoading: false,
    })
    jest
      .mocked(useEarnTokens)
      .mockReturnValue({ usdc: mockUSDCoin, dai: mockDaiToken })
  })

  it('deposits the exact amount from the chosen account', async () => {
    await renderForm('usdc', { isOpen: true }, '', {
      balances: [
        createMockEarnBalance('usdc', { available: '5000000' }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          available: '7654321',
        }),
      ],
    })
    await act(async () =>
      screen.getByText(`${mockEthAccount.name} (7.65432 USDC)`).click(),
    )
    await clickButton(S.BRAVE_SWAP_MAX)
    await clickButton(`${S.BRAVE_WALLET_DEPOSIT_X} 7.65432 USDC`)
    expect(add).toHaveBeenCalledWith({
      type: 'deposit',
      optionId: 'usdc',
      accountId: mockEthAccount.accountId,
      amount: '7654321',
      validatorAddress: undefined,
    })
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('')
  })

  it("doesn't take a missing balance for an empty account", async () => {
    await renderForm('usdc', { isOpen: true }, '', { balances: [] })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '4')
    expect(getError()).toBeEmptyDOMElement()
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 USDC`)).toBeDisabled()
  })

  it('waits until the network confirmed the last change', async () => {
    await renderForm('usdc', { isOpen: true }, '5000000', {
      pendingAccounts: new Set([mockAccount.accountId.uniqueKey]),
    })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '4')
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 USDC`)).toBeDisabled()
  })

  it('keeps the amount if it added no transaction', async () => {
    add.mockResolvedValue(false)
    jest.mocked(useAddEarnTransactions).mockReturnValue({
      add,
      approvalCleanupFailed: false,
      isError: true,
      isLoading: false,
    })
    await renderForm('usdc', { isOpen: true }, '5000000')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '4')
    await clickButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 USDC`)
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('4')
    expect(
      screen.getByText(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR),
    ).toBeInTheDocument()
  })

  it('warns when an approval may still be awaiting confirmation', async () => {
    jest.mocked(useAddEarnTransactions).mockReturnValue({
      add,
      approvalCleanupFailed: true,
      isError: true,
      isLoading: false,
    })
    await renderForm('usdc', { isOpen: true }, '5000000')
    expect(
      screen.getByText(S.BRAVE_WALLET_DEPOSIT_APPROVAL_CLEANUP_ERROR),
    ).toBeInTheDocument()
  })

  it('keeps some ETH to pay the network', async () => {
    await renderForm('eth', { isOpen: true }, '5000000000000000')
    await clickButton(S.BRAVE_SWAP_MAX)
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('0.003')
    expect(getError()).toBeEmptyDOMElement()
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_STAKE_AMOUNT} 0.003 ETH`),
    ).toBeEnabled()

    await typeText(S.BRAVE_WALLET_SWAP_FROM, '0.0031')
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_LARGEST_AMOUNT} 0.003 ETH`),
    ).toBeInTheDocument()
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_STAKE_AMOUNT} 0.0031 ETH`),
    ).toBeDisabled()
  })

  it('tells an amount that the user can enter', async () => {
    await renderForm('usdc', { isOpen: true }, '1234567891')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '1234.57')
    expect(
      screen.getByText(
        `${S.BRAVE_WALLET_EARN_LARGEST_AMOUNT} 1,234.567891 USDC`,
      ),
    ).toBeInTheDocument()
  })

  it('tells that the place takes no more', async () => {
    await renderForm('usdc', { isOpen: true, room: '3000000' }, '5000000')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '4')
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_PLACE_LIMIT} Aave 3 USDC`),
    ).toBeInTheDocument()
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 USDC`)).toBeDisabled()
  })

  it('says what a user gets even if the rate is missing', async () => {
    await renderForm('eth', { isOpen: true }, '5000000000000000')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '0.001')
    expect(screen.getByText('stETH')).toBeInTheDocument()
    expect(
      screen.queryByText(S.BRAVE_WALLET_EARN_YOU_EARN),
    ).not.toBeInTheDocument()
  })

  it('estimates the interest of DAI in USDS', async () => {
    await renderForm(
      'dai',
      { isOpen: true, perYear: 0.04 },
      '200000000000000000000',
    )
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR} 4 USDS`),
    ).toBeInTheDocument()
  })

  it.each([
    // Only USDC can be swapped for ETH without ETH.
    ['usdc', 'USDC', S.BRAVE_WALLET_SWAP_FOR_ETH_HINT],
    ['dai', 'DAI', S.BRAVE_WALLET_ADD_ETH_HINT],
  ] as const)('needs ETH to deposit %s', async (optionId, symbol, hint) => {
    await renderForm(optionId, { isOpen: true }, '4000000000000000000', {
      allBalances: [createMockEarnBalance('eth')],
    })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '4')
    expect(screen.getByText(`${hint} ${mockAccount.name}`)).toBeInTheDocument()
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 ${symbol}`)).toBeDisabled()
  })

  it('needs no ETH in other accounts, and no other coins', async () => {
    await renderForm('usdc', { isOpen: true }, '5000000', {
      allBalances: [
        createMockEarnBalance('eth', { available: '1' }),
        createMockEarnBalance('eth', { accountId: mockEthAccount.accountId }),
        createMockEarnBalance('usdt'),
      ],
    })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '4')
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 USDC`)).toBeEnabled()
  })

  it('adds the deposit of the stake account to a stake', async () => {
    await renderForm('sol', STAKING_RATE, '3007282880')
    await clickButton(S.BRAVE_SWAP_MAX)
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('3')
    // With the rate of the validator, not with the usual one.
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR} 0.15 SOL`),
    ).toBeInTheDocument()
    expect(screen.getByText('0.00228288 SOL')).toBeInTheDocument()

    await clickButton(`${S.BRAVE_WALLET_EARN_STAKE_AMOUNT} 3 SOL`)
    expect(add).toHaveBeenCalledWith({
      type: 'deposit',
      optionId: 'sol',
      accountId: mockSolanaAccount.accountId,
      amount: '3002282880',
      validatorAddress: mockValidatorAddress,
    })
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('')
  })

  it('still allows staking with commission but no yield estimate', async () => {
    const validators = [{ address: mockValidatorAddress, commission: 3 }]
    await renderForm(
      'sol',
      { isOpen: true, staking: { ...mockStaking, validators } },
      '3007282880',
    )
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '2')
    expect(
      document.querySelector(`leo-option[value="${mockValidatorAddress}"]`),
    ).toHaveTextContent('3%')
    expect(
      screen.queryByText(S.BRAVE_WALLET_EARN_YOU_EARN),
    ).not.toBeInTheDocument()
    expect(getButton(`${S.BRAVE_WALLET_EARN_STAKE_AMOUNT} 2 SOL`)).toBeEnabled()
  })

  it("doesn't stake less than the network allows", async () => {
    await renderForm('sol', STAKING_RATE, '3007282880')
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '0.9')
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_SMALLEST_AMOUNT} 1 SOL`),
    ).toBeInTheDocument()
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_STAKE_AMOUNT} 0.9 SOL`),
    ).toBeDisabled()
  })

  it('offers to create an account if the coin has none', async () => {
    await renderForm('sol', STAKING_RATE, '0', { balances: [] }, [mockAccount])
    expect(
      screen.getByText(S.BRAVE_WALLET_CREATE_ACCOUNT_YES),
    ).toBeInTheDocument()
  })

  it("doesn't stake without a validator", async () => {
    await renderForm('sol', STAKING_RATE, '3007282880', {
      validatorChoice: {
        choices: mockStaking.validators,
        selected: undefined,
        select: jest.fn(),
      },
    })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '2')
    expect(
      getButton(`${S.BRAVE_WALLET_EARN_STAKE_AMOUNT} 2 SOL`),
    ).toBeDisabled()
  })
})
