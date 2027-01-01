// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// types
import type { EarnRates } from '$wallet/common/slices/endpoints/earn.endpoints'
import type { EarnBalance } from '$wallet/utils/earn_balance_utils'

// hooks
import {
  useEarnBalances,
  useEarnFiat,
  useEarnRate,
  useEarnRates,
  useEarnTokens,
  usePendingEarnAccounts,
} from '$wallet/common/hooks/use_earn'
import { useAddEarnTransactions } from './hooks/use_add_earn_transactions'
import { useEarnedAmount } from './hooks/use_earned_amount'

// options
import {
  EARN_OPTIONS,
  EarnOptionId,
  getEarnOption,
} from '$wallet/options/earn_options'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import Amount from '$wallet/utils/amount'
import { clickButton, getButton, typeText } from '$wallet/utils/nala_test_utils'
import { makeEarnRoute } from '$wallet/utils/routes-utils'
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
  createMockEarnBalance,
  createMockStake,
  mockStaking,
} from '$wallet/stories/mock-data/mock-earn'
import {
  mockEthMainnet,
  mockSepolia,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'

// components
import { Earn } from './earn'

jest.mock('$wallet/common/hooks/use_earn')
jest.mock('./hooks/use_add_earn_transactions')
jest.mock('./hooks/use_earned_amount')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const add = jest.fn()

const renderEarn = async (props: {
  optionId?: EarnOptionId
  accountKey?: string
  balances?: EarnBalance[]
  /** What the deposits earned, by the unique key of the account. */
  earned?: Record<string, string>
  isIncomplete?: boolean
  isPending?: boolean
  rates?: EarnRates
  /** The other coins are worth one dollar for each of their smallest units. */
  withoutPrice?: EarnOptionId
}) => {
  const {
    balances = [],
    earned = {},
    isIncomplete = false,
    isPending = false,
    optionId,
    rates = {},
    withoutPrice,
  } = props
  const refetch = jest.fn()
  jest.mocked(useEarnBalances).mockReturnValue({
    balances,
    isIncomplete,
    isLoading: false,
    refetch,
  })
  jest.mocked(useEarnFiat).mockReturnValue({
    fiatCurrency: 'USD',
    getFiat: (id, value) =>
      id === withoutPrice ? undefined : new Amount(value),
  })
  jest
    .mocked(usePendingEarnAccounts)
    .mockReturnValue(
      new Set(isPending ? [mockAccount.accountId.uniqueKey] : []),
    )
  jest.mocked(useAddEarnTransactions).mockReturnValue({
    add,
    approvalCleanupFailed: false,
    isError: false,
    isLoading: false,
  })
  jest
    .mocked(useEarnedAmount)
    .mockImplementation((_, { accountId }) => earned[accountId.uniqueKey])
  jest.mocked(useEarnRate).mockImplementation((option) => ({
    isLoading: false,
    rate: option && rates[option.id],
  }))
  jest.mocked(useEarnRates).mockReturnValue(rates)
  jest.mocked(useEarnTokens).mockReturnValue({})
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockEthAccount, mockSolanaAccount],
      networks: [mockSepolia, mockEthMainnet, mockSolanaMainnetNetwork],
    },
  )
  const makePage = () => (
    <MemoryRouter
      initialEntries={[
        optionId ? makeEarnRoute(optionId, props.accountKey) : '/',
      ]}
    >
      <Earn />
    </MemoryRouter>
  )
  const { container, rerender } = await act(async () =>
    render(makePage(), renderComponentOptionsWithMockStore(store)),
  )
  return {
    container,
    refetch,
    rerender: () => act(async () => rerender(makePage())),
  }
}

const clickText = (text: string) =>
  act(async () => screen.getByText(text).click())

/** The texts of the rows that lead to a way to earn. */
const getRows = (container: HTMLElement) =>
  [...container.querySelectorAll('button')].map((row) =>
    [...row.querySelectorAll('span')].map(({ textContent }) => textContent),
  )

describe('Earn', () => {
  it('only counts stakes that earn', async () => {
    const { container } = await renderEarn({
      balances: [
        createMockEarnBalance('sol', {
          deposited: '1234',
          stakes: [
            createMockStake('starting', '1000'),
            createMockStake('earning', '200'),
            createMockStake('stopping', '30'),
            createMockStake('stopped', '4'),
          ],
        }),
      ],
      rates: { sol: { perYear: 0.05, isOpen: true } },
    })
    expect(container).toHaveTextContent('$230.00')
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_EARN_YEARLY_ESTIMATE} $10.00`,
    )
  })

  it('does not need a rate for a stopped stake to estimate other positions', async () => {
    const { container } = await renderEarn({
      balances: [
        createMockEarnBalance('sol', {
          deposited: '1000',
          stakes: [createMockStake('stopped', '1000')],
        }),
        createMockEarnBalance('usdc', { deposited: '100' }),
      ],
      rates: { usdc: { perYear: 0.03, isOpen: true } },
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_EARN_YEARLY_ESTIMATE} $3.00`,
    )
  })

  it('estimates nothing if a rate is missing', async () => {
    const { container } = await renderEarn({
      balances: [
        createMockEarnBalance('usdc', { deposited: '100' }),
        createMockEarnBalance('usds', { deposited: '20' }),
      ],
      rates: { usdc: { perYear: 0.03, isOpen: true } },
    })
    expect(container).toHaveTextContent('$120.00')
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_YEARLY_ESTIMATE)
  })

  it('shows no total if a price is missing', async () => {
    const { container } = await renderEarn({
      balances: [
        createMockEarnBalance('usdc', { deposited: '100' }),
        createMockEarnBalance('usds', { deposited: '20' }),
      ],
      rates: { usdc: { perYear: 0.03, isOpen: true } },
      withoutPrice: 'usds',
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_EARN_EARNING_NOW}\u2013`,
    )
  })

  it('lists what every account deposited and earned', async () => {
    const { container } = await renderEarn({
      balances: [
        createMockEarnBalance('usdc', { deposited: '5000000' }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          deposited: '7000000',
        }),
      ],
      earned: { [mockEthAccount.accountId.uniqueKey]: '1000000' },
    })
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_PENDING)
    expect(getRows(container).slice(0, 2)).toEqual([
      [
        '5 USDC',
        `Aave \u00b7 ${mockAccount.name}`,
        '\u2013',
        S.BRAVE_WALLET_EARN_A_YEAR,
      ],
      [
        '7 USDC',
        `Aave \u00b7 ${mockEthAccount.name} \u00b7 ${S.BRAVE_WALLET_EARN_EARNED_AMOUNT} 1 USDC`,
        '\u2013',
        S.BRAVE_WALLET_EARN_A_YEAR,
      ],
    ])
  })

  it('shows that the first deposit is on its way', async () => {
    const { container } = await renderEarn({ isPending: true })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_EARN_PENDING)
  })

  it('lists every way to earn, the largest balance first', async () => {
    const { container } = await renderEarn({
      balances: [
        createMockEarnBalance('usdt', { available: '6000000' }),
        createMockEarnBalance('usdc', { available: '5000000' }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          available: '2000000',
        }),
        createMockEarnBalance('dai'),
      ],
      rates: {
        usdc: { perYear: 0.03, isOpen: true },
        usdt: { perYear: 0.04, isOpen: false },
      },
    })
    const rows = getRows(container)
    expect(rows).toHaveLength(EARN_OPTIONS.length)
    expect(rows.slice(0, 3)).toEqual([
      [
        'USDC',
        `Aave \u00b7 ${S.BRAVE_WALLET_EARN_YOU_HAVE_AMOUNT} 7 USDC`,
        '3.00%',
        S.BRAVE_WALLET_EARN_A_YEAR,
      ],
      [
        'Tether',
        `Aave \u00b7 ${S.BRAVE_WALLET_EARN_YOU_HAVE_AMOUNT} 6 USDT`,
        '4.00%',
        S.BRAVE_WALLET_EARN_CLOSED_NOW,
      ],
      ['Ethereum', 'Lido', '\u2013', S.BRAVE_WALLET_EARN_A_YEAR],
    ])
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_EARNING_NOW)
    expect(container.querySelector('leo-alert')).not.toBeInTheDocument()
  })

  it.each([
    ['overview', undefined],
    ['page of a coin', 'usdc'],
  ] as const)(
    'warns on the %s that a balance is missing',
    async (_, optionId) => {
      const { container } = await renderEarn({
        optionId,
        balances: [createMockEarnBalance('usdc')],
        isIncomplete: true,
        rates: { usdc: { perYear: 0.03, isOpen: true } },
      })
      expect(container.querySelector('leo-alert')).toHaveTextContent(
        S.BRAVE_WALLET_EARN_BALANCES_INCOMPLETE,
      )
    },
  )

  it.each(EARN_OPTIONS.map(({ id }) => id))(
    'takes deposits of %s even if its rate is missing',
    async (id) => {
      const { container } = await renderEarn({
        optionId: id,
        balances: [createMockEarnBalance(id, { available: '1' })],
        rates: {
          [id]: {
            isOpen: true,
            staking: id === 'sol' ? mockStaking : undefined,
          },
        },
      })
      expect(container.querySelector('leo-input')).toBeInTheDocument()
      expect(container.querySelector('leo-alert')).not.toBeInTheDocument()
    },
  )

  it.each([
    [undefined, S.BRAVE_WALLET_EARN_PLACE_UNREACHABLE],
    [false, S.BRAVE_WALLET_EARN_PLACE_CLOSED],
  ])('takes no deposits if isOpen is %s', async (isOpen, text) => {
    const { container } = await renderEarn({
      optionId: 'eth',
      balances: [createMockEarnBalance('eth')],
      rates: { eth: { perYear: 0.03, isOpen } },
    })
    expect(container).toHaveTextContent(`${text} Lido`)
    expect(container.querySelector('leo-input')).not.toBeInTheDocument()
  })

  it('offers no staking without a good validator', async () => {
    const { container } = await renderEarn({
      optionId: 'sol',
      balances: [createMockEarnBalance('sol')],
      rates: {
        sol: { isOpen: false, staking: { ...mockStaking, validators: [] } },
      },
    })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_EARN_STAKING_UNAVAILABLE)
    expect(container.querySelector('leo-input')).not.toBeInTheDocument()
  })

  it('lets people take out USDS that they deposited as DAI', async () => {
    await renderEarn({
      optionId: 'dai',
      balances: [
        createMockEarnBalance('dai'),
        createMockEarnBalance('usds', { deposited: '2000000000000000000' }),
      ],
      rates: { dai: { perYear: 0.04, isOpen: true } },
    })
    expect(screen.getByText('2 USDS')).toBeInTheDocument()

    await clickText(S.BRAVE_WALLET_EARN_TAKE_OUT)
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '1')
    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 1 USDS`)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'withdraw', optionId: 'usds' }),
    )
  })

  it('stakes SOL with the validator that the user chose', async () => {
    const otherValidator = {
      address: mockSolanaAccount.address,
      commission: 0,
      rate: 0.06,
    }
    const validators = [...mockStaking.validators, otherValidator]
    const { container } = await renderEarn({
      optionId: 'sol',
      balances: [createMockEarnBalance('sol', { available: '9000000000' })],
      rates: { sol: { isOpen: true, staking: { ...mockStaking, validators } } },
    })
    // The first choice is random.
    for (const { address } of validators) {
      const option = container.querySelector<HTMLElement>(
        `leo-option[value="${address}"]`,
      )
      await act(async () => option?.click())
      await typeText(S.BRAVE_WALLET_SWAP_FROM, '2')
      await clickButton(`${S.BRAVE_WALLET_EARN_STAKE_AMOUNT} 2 SOL`)
      expect(add).toHaveBeenLastCalledWith(
        expect.objectContaining({ validatorAddress: address }),
      )
    }
  })

  it('needs ETH to deposit another coin', async () => {
    const { container } = await renderEarn({
      optionId: 'usdc',
      balances: [
        createMockEarnBalance('eth'),
        createMockEarnBalance('usdc', { available: '5000000' }),
      ],
      rates: { usdc: { isOpen: true } },
    })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_ADD_ETH_HINT)
  })

  it('shows the deposits of a coin, and what they earned', async () => {
    const { container } = await renderEarn({
      optionId: 'usdc',
      balances: [
        createMockEarnBalance('usdc', { deposited: '5000000' }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          deposited: '7000000',
        }),
        createMockEarnBalance('usdt', { deposited: '9000000' }),
      ],
      earned: { [mockEthAccount.accountId.uniqueKey]: '1000000' },
      rates: { usdc: { perYear: 0.03, isOpen: true } },
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR} 3.00%`,
    )
    expect(container).toHaveTextContent(
      `${mockAccount.name}5 USDC${mockEthAccount.name}7 USDC${S.BRAVE_WALLET_EARN_EARNED_SO_FAR}1 USDC`,
    )
    // The page would show the deposit of USDT in its own coin.
    expect(container).not.toHaveTextContent('9 USDC')
  })

  it('withdraws from the position the user selected on the overview', async () => {
    await renderEarn({
      balances: [
        createMockEarnBalance('usdc', { deposited: '5000000' }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          deposited: '7000000',
        }),
      ],
      rates: { usdc: { isOpen: true } },
    })

    await clickText('7 USDC')
    expect(usePendingEarnAccounts).toHaveBeenLastCalledWith(
      getEarnOption('usdc'),
      mockEthAccount.accountId.uniqueKey,
    )
    await clickText(S.BRAVE_WALLET_EARN_TAKE_OUT)
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '1')
    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 1 USDC`)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'withdraw',
        accountId: mockEthAccount.accountId,
      }),
    )
  })

  it('keeps the selected position through a partial refresh and reordering', async () => {
    const first = createMockEarnBalance('usdc', { deposited: '5000000' })
    const balances = [
      first,
      createMockEarnBalance('usdc', {
        accountId: mockEthAccount.accountId,
        deposited: '7000000',
      }),
    ]
    const { container, rerender } = await renderEarn({
      balances,
      rates: { usdc: { isOpen: true } },
    })
    await clickText('5 USDC')
    balances.shift()
    await rerender()
    expect(container).toHaveTextContent(S.BRAVE_WALLET_EARN_BALANCES_INCOMPLETE)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_TAKE_OUT)
    balances.push(first)
    await rerender()
    await clickText(S.BRAVE_WALLET_EARN_TAKE_OUT)
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '1')
    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 1 USDC`)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'withdraw',
        accountId: mockAccount.accountId,
      }),
    )
  })

  it('never offers another deposit when opened from Private Earn', async () => {
    const { container } = await renderEarn({
      optionId: 'usdc',
      accountKey: mockEthAccount.accountId.uniqueKey,
      balances: [
        createMockEarnBalance('usdc', { deposited: '7000000' }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          available: '5000000',
        }),
      ],
      rates: { usdc: { isOpen: true } },
    })
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_TAKE_OUT)
    expect(container).not.toHaveTextContent(mockAccount.name)
    expect(container).toHaveTextContent(mockEthAccount.name)
  })

  it('does not use a cached balance of an account that is gone', async () => {
    const { container } = await renderEarn({
      optionId: 'usdc',
      accountKey: 'gone',
      balances: [
        createMockEarnBalance('usdc', { available: '5000000' }),
        createMockEarnBalance('usdc', {
          accountId: { ...mockEthAccount.accountId, uniqueKey: 'gone' },
          deposited: '7000000',
          available: '8000000',
        }),
      ],
      rates: { usdc: { isOpen: true } },
    })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_EARN_BALANCES_INCOMPLETE)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_TAKE_OUT)
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '1')
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 1 USDC`)).toBeDisabled()
  })

  it('keeps the requested account when its first balance is missing', async () => {
    const balances = [createMockEarnBalance('usdc', { deposited: '7000000' })]
    const { container, rerender } = await renderEarn({
      optionId: 'usdc',
      accountKey: mockEthAccount.accountId.uniqueKey,
      balances,
      rates: { usdc: { isOpen: true } },
    })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_EARN_BALANCES_INCOMPLETE)
    expect(container.querySelector('leo-option')).toBeNull()
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_TAKE_OUT)

    balances.push(
      createMockEarnBalance('usdc', {
        accountId: mockEthAccount.accountId,
        deposited: '5000000',
      }),
    )
    await rerender()
    await clickText(S.BRAVE_WALLET_EARN_TAKE_OUT)
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '1')
    await clickButton(`${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 1 USDC`)
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'withdraw',
        accountId: mockEthAccount.accountId,
      }),
    )
  })

  it('offers the account with most of the coin first', async () => {
    const { container } = await renderEarn({
      optionId: 'usdc',
      balances: [
        createMockEarnBalance('usdc', { available: '5000000' }),
        createMockEarnBalance('usdt', { available: '9000000' }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          available: '7000000',
        }),
      ],
      rates: { usdc: { isOpen: true } },
    })
    const options = [...container.querySelectorAll('leo-option')]
    expect(options.map(({ textContent }) => textContent)).toEqual([
      `${mockEthAccount.name} (7 USDC)`,
      `${mockAccount.name} (5 USDC)`,
    ])
  })

  it.each([
    ['usdc', `${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} USDC`],
    ['eth', `${S.BRAVE_WALLET_EARN_SWAP_BACK} stETH ETH`],
    ['sol', S.BRAVE_WALLET_EARN_STAKE_STOPPED],
  ] as const)('knows how %s comes back', async (id, text) => {
    const { container } = await renderEarn({
      optionId: id,
      balances: [
        createMockEarnBalance(id, {
          deposited: '1',
          stakes: id === 'sol' ? [createMockStake('stopped', '1')] : [],
        }),
      ],
      rates: { [id]: { isOpen: true } },
    })
    expect(container).not.toHaveTextContent(text)
    await clickText(S.BRAVE_WALLET_EARN_TAKE_OUT)
    expect(container).toHaveTextContent(text)
    await clickText(S.BRAVE_WALLET_EARN_PUT_IN)
    expect(container).not.toHaveTextContent(text)
  })

  it('offers nothing to take out without a deposit', async () => {
    const { container } = await renderEarn({
      optionId: 'usdc',
      balances: [createMockEarnBalance('usdc', { available: '1' })],
      rates: { usdc: { isOpen: true } },
    })
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_TAKE_OUT)
  })

  it('takes deposits again after everything came back', async () => {
    const { rerender } = await renderEarn({
      optionId: 'usdc',
      balances: [createMockEarnBalance('usdc', { deposited: '5000000' })],
      rates: { usdc: { isOpen: true } },
    })
    await clickText(S.BRAVE_WALLET_EARN_TAKE_OUT)
    jest.mocked(useEarnBalances).mockReturnValue({
      balances: [createMockEarnBalance('usdc', { available: '5000000' })],
      isIncomplete: false,
      isLoading: false,
      refetch: jest.fn(),
    })
    await rerender()
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '4')
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 USDC`)).toBeEnabled()
  })

  it('waits for the last change, and then reads the balances', async () => {
    const { container, refetch, rerender } = await renderEarn({
      optionId: 'usdc',
      balances: [createMockEarnBalance('usdc', { available: '5000000' })],
      isPending: true,
      rates: { usdc: { isOpen: true } },
    })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '4')
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 USDC`)).toBeDisabled()
    expect(container).toHaveTextContent(S.BRAVE_WALLET_EARN_PENDING)
    expect(refetch).not.toHaveBeenCalled()

    jest.mocked(usePendingEarnAccounts).mockReturnValue(new Set<string>())
    await rerender()
    expect(getButton(`${S.BRAVE_WALLET_DEPOSIT_X} 4 USDC`)).toBeEnabled()
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_PENDING)
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('only waits on the affected account when switching between positions', async () => {
    const { refetch, rerender } = await renderEarn({
      optionId: 'usdc',
      balances: [
        createMockEarnBalance('usdc', {
          available: '5000000',
          deposited: '5000000',
        }),
        createMockEarnBalance('usdc', {
          accountId: mockEthAccount.accountId,
          available: '4000000',
          deposited: '4000000',
        }),
      ],
      isPending: true,
      rates: { usdc: { isOpen: true } },
    })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '1')
    const deposit = `${S.BRAVE_WALLET_DEPOSIT_X} 1 USDC`
    expect(getButton(deposit)).toBeDisabled()
    await clickText(`${mockEthAccount.name} (4 USDC)`)
    expect(getButton(deposit)).toBeEnabled()

    await clickText(S.BRAVE_WALLET_EARN_TAKE_OUT)
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '1')
    const withdraw = `${S.BRAVE_WALLET_EARN_TAKE_OUT_AMOUNT} 1 USDC`
    expect(getButton(withdraw)).toBeDisabled()
    await clickText(`${mockEthAccount.name} (4 USDC)`)
    expect(getButton(withdraw)).toBeEnabled()
    jest
      .mocked(usePendingEarnAccounts)
      .mockReturnValue(new Set([mockEthAccount.accountId.uniqueKey]))
    await rerender()
    expect(getButton(withdraw)).toBeDisabled()
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('shows the contract that takes the deposits', async () => {
    await renderEarn({ optionId: 'usdc' })
    const openCrossSiteUrl = jest.fn()
    getAPIProxy().panelHandler!.openCrossSiteUrl = openCrossSiteUrl
    await clickButton(S.BRAVE_WALLET_EARN_VIEW_CONTRACT)
    expect(openCrossSiteUrl).toHaveBeenCalledWith({
      url: `https://etherscan.io/address/${getEarnOption('usdc').contractAddress}`,
    })
  })

  it('shows no contract for stakes of SOL', async () => {
    const { container } = await renderEarn({ optionId: 'sol' })
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_EARN_VIEW_CONTRACT)
  })
})
