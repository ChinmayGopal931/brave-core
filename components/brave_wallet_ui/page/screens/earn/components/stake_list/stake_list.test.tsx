// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render, screen } from '@testing-library/react'

// types
import type { SolanaStake } from '$wallet/utils/earn_balance_utils'

// hooks
import {
  useAddEarnTransactions, //
} from '../../hooks/use_add_earn_transactions'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
import { clickButton, getButton } from '$wallet/utils/nala_test_utils'

// mocks
import { mockSolanaAccount } from '$wallet/common/constants/mocks'
import {
  createMockEarnBalance,
  createMockStake,
  mockStaking,
} from '$wallet/stories/mock-data/mock-earn'

// components
import { StakeList } from './stake_list'

jest.mock('../../hooks/use_add_earn_transactions')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const add = jest.fn()

const renderStake = (
  state: SolanaStake['state'],
  overrides?: Partial<React.ComponentProps<typeof StakeList>>,
) => {
  const stake = createMockStake(state, '3002282880')
  const { container } = render(
    <StakeList
      option={getEarnOption('sol')}
      balances={[
        // Has no button of its own.
        createMockEarnBalance('sol', {
          accountId: { ...mockSolanaAccount.accountId, uniqueKey: 'other' },
          stakes: [createMockStake('stopping', '1')],
        }),
        createMockEarnBalance('sol', { stakes: [stake] }),
      ]}
      staking={mockStaking}
      pendingAccounts={new Set<string>()}
      {...overrides}
    />,
  )
  return { container, stake }
}

describe('StakeList', () => {
  beforeEach(() => {
    jest.mocked(useAddEarnTransactions).mockReturnValue({
      add,
      approvalCleanupFailed: false,
      isError: false,
      isLoading: false,
    })
  })

  it.each([
    ['starting', S.BRAVE_WALLET_EARN_STOP, 'stop'],
    ['earning', S.BRAVE_WALLET_EARN_STOP, 'stop'],
    ['stopped', S.BRAVE_WALLET_EARN_TAKE_OUT, 'withdraw'],
  ] as const)('changes a stake that is %s', async (state, button, type) => {
    const { stake } = renderStake(state)
    await clickButton(button)
    expect(add).toHaveBeenCalledWith({
      type,
      optionId: 'sol',
      accountId: mockSolanaAccount.accountId,
      stake,
    })
  })

  it('offers nothing while a stake stops', () => {
    const { container } = renderStake('stopping')
    expect(container.querySelector('leo-button')).not.toBeInTheDocument()
  })

  it.each([
    ['starting', `${S.BRAVE_WALLET_EARN_STAKE_STARTS_IN} 2 hours`],
    ['earning', `${S.BRAVE_WALLET_EARN_STAKE_EARNS} Vote***1111`],
    ['stopped', S.BRAVE_WALLET_EARN_STAKE_STOPPED],
  ] as const)('tells what a stake does: %s', (state, text) => {
    renderStake(state)
    expect(screen.getByText('3.00228 SOL')).toBeInTheDocument()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_STAKE_STOPS_IN} 2 hours`),
    ).toBeInTheDocument()
  })

  it('tells no time if the network does not say when it changes', () => {
    renderStake('starting', { staking: undefined })
    expect(
      screen.getByText(S.BRAVE_WALLET_EARN_STAKE_STARTS),
    ).toBeInTheDocument()
    expect(
      screen.getByText(S.BRAVE_WALLET_EARN_STAKE_STOPS),
    ).toBeInTheDocument()
  })

  it.each([
    ['earning', S.BRAVE_WALLET_EARN_STOP],
    ['stopped', S.BRAVE_WALLET_EARN_TAKE_OUT],
  ] as const)('waits for the last change of a stake: %s', (state, button) => {
    renderStake(state, {
      pendingAccounts: new Set([mockSolanaAccount.accountId.uniqueKey]),
    })
    expect(getButton(button)).toBeDisabled()
  })

  it('allows stopping a stake while another account is busy', () => {
    renderStake('earning', { pendingAccounts: new Set(['other']) })
    expect(getButton(S.BRAVE_WALLET_EARN_STOP)).toBeEnabled()
  })

  it('tells that it added no transaction', () => {
    jest.mocked(useAddEarnTransactions).mockReturnValue({
      add,
      approvalCleanupFailed: false,
      isError: true,
      isLoading: false,
    })
    const { container } = renderStake('earning')
    expect(container).toHaveTextContent(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR)
  })
})
