// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// Types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'
import type { EarnRate } from '$wallet/utils/earn_rate_utils'

// Hooks
import { useEarnRate } from '$wallet/common/hooks/use_earn'

// Options
import { getEarnOption } from '$wallet/options/earn_options'

// Utils
import { getAPIProxy } from '../../../common/async/bridge'
import {
  getDepositCall,
  getWithdrawCall,
} from '$wallet/utils/earn_transaction_utils'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import {
  mockUSDCoin, //
} from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockEthMainnet,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'
import { mockStaking } from '$wallet/stories/mock-data/mock-earn'
import {
  createMockContractCall,
  createMockStakeTransaction,
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { ConfirmEarnPanel } from './confirm_earn_panel'

jest.mock('$wallet/common/hooks/use_earn')

// The real button waits before it can be clicked.
jest.mock('../confirm_reject_buttons/confirm_reject_buttons', () => ({
  ConfirmRejectButtons: ({ onConfirm }: { onConfirm: () => void }) => (
    <button onClick={onConfirm}>Confirm</button>
  ),
}))

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const USDC = getEarnOption('usdc')

const STAKING_RATE: EarnRate = {
  perYear: 0.04,
  isOpen: true,
  staking: {
    ...mockStaking,
    validators: [
      { address: mockSolanaAccount.address, commission: 0, rate: 0.06 },
      ...mockStaking.validators,
    ],
  },
}

const renderPanel = async (
  transaction: SerializableTransactionInfo,
  rate?: EarnRate,
  userAssets: BraveWallet.BlockchainToken[] = [mockUSDCoin],
  allowance = '0xffffffff',
) => {
  jest.mocked(useEarnRate).mockReturnValue({ isLoading: false, rate })
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      networks: [mockEthMainnet, mockSolanaMainnetNetwork],
      transactionInfos: [deserializeTransaction(transaction)],
      userAssets,
    },
  )
  const { braveWalletService, jsonRpcService, txService } = getAPIProxy()
  const getAllowance = jest.fn().mockResolvedValue({
    allowance,
    error: BraveWallet.ProviderError.kSuccess,
    errorMessage: '',
  })
  jsonRpcService.getERC20TokenAllowance = getAllowance
  const addUserAsset = jest.fn().mockResolvedValue({ success: true })
  braveWalletService.addUserAsset = addUserAsset
  const approveTransaction = jest.fn().mockResolvedValue({ success: true })
  txService.approveTransaction = approveTransaction
  const { container } = render(
    <ConfirmEarnPanel />,
    renderComponentOptionsWithMockStore(store),
  )
  await screen.findByText('Confirm')
  return { addUserAsset, approveTransaction, container, getAllowance }
}

describe('ConfirmEarnPanel', () => {
  const deposit = createMockContractCall(
    getDepositCall(USDC, '1234567891', mockAccount.address),
  )
  const stake = createMockStakeTransaction(
    BraveWallet.SolanaStakeInstruction.kDelegateStake,
  )
  const withdrawal = createMockContractCall(
    getWithdrawCall(USDC, '1234567891', mockAccount.address, '0'),
  )

  it('shows what a deposit does', async () => {
    await renderPanel(deposit, { perYear: 0.035, isOpen: true })
    for (const text of [
      S.BRAVE_WALLET_ACCOUNTS_DEPOSIT,
      '1,234.567891 USDC',
      `${S.BRAVE_WALLET_EARN_CONFIRM_DEPOSIT_DESCRIPTION} ${mockAccount.name} Aave`,
      `${S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR} 3.50%`,
      `${S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR} 43.2099 USDC`,
      'aUSDC',
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
  })

  it.each([
    ['deposit', deposit, 'aUSDC'],
    ['stake', stake, 'Vote***1111'],
  ])('estimates nothing for a %s without a rate', async (_, tx, text) => {
    await renderPanel(tx)
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(
      screen.queryByText(S.BRAVE_WALLET_EARN_YOU_EARN),
    ).not.toBeInTheDocument()
  })

  it.each([
    ['0x499602d2', 1],
    ['0x499602d3', 0],
  ])(
    'needs an approval for the whole deposit: %s',
    async (allowance, errorCount) => {
      const { getAllowance } = await renderPanel(
        deposit,
        undefined,
        undefined,
        allowance,
      )
      expect(getAllowance).toHaveBeenCalledWith(
        USDC.assetAddress,
        mockAccount.address,
        USDC.contractAddress,
        USDC.chainId,
      )
      expect(
        screen.queryAllByText(S.BRAVE_WALLET_APPROVAL_MISSING_ERROR),
      ).toHaveLength(errorCount)
    },
  )

  it.each([
    [
      'deposit of ETH',
      createMockContractCall(
        getDepositCall(getEarnOption('eth'), '100', mockAccount.address),
      ),
    ],
    ['stake', stake],
    ['withdrawal', withdrawal],
  ])('needs no approval for a %s', async (_, tx) => {
    const { getAllowance } = await renderPanel(tx)
    expect(getAllowance).not.toHaveBeenCalled()
  })

  it('estimates a stake with the rate of its validator', async () => {
    await renderPanel(stake, STAKING_RATE)
    for (const text of [
      '3.00228288 SOL',
      `${S.BRAVE_WALLET_EARN_CONFIRM_STAKE_DESCRIPTION} ${mockSolanaAccount.name}`,
      `${S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR} 5.00%`,
      // The part that comes back at the end earns nothing.
      `${S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR} 0.15 SOL`,
      'Vote***1111',
      '0.00228288 SOL',
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
    expect(
      screen.queryByText(S.BRAVE_WALLET_ACCOUNTS_DEPOSIT),
    ).not.toBeInTheDocument()
  })

  it('estimates nothing for a validator that is not good anymore', async () => {
    await renderPanel(stake, {
      ...STAKING_RATE,
      staking: { ...mockStaking, validators: [] },
    })
    expect(
      screen.queryByText(S.BRAVE_WALLET_EARN_YOU_EARN),
    ).not.toBeInTheDocument()
  })

  it('tells that everything comes back', async () => {
    const { container } = await renderPanel(
      createMockContractCall(
        getWithdrawCall(USDC, undefined, mockAccount.address, '0'),
      ),
    )
    expect(
      screen.getByText(`${S.BRAVE_WALLET_EARN_ALL_COINS} USDC`),
    ).toBeInTheDocument()
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_EARN_CONFIRM_WITHDRAWAL_DESCRIPTION} Aave ${mockAccount.name}`,
    )
  })

  it('promises nothing for a withdrawal', async () => {
    await renderPanel(withdrawal, { perYear: 0.035, isOpen: true })
    expect(screen.getByText('1,234.567891 USDC')).toBeInTheDocument()
    for (const text of [
      S.BRAVE_WALLET_EARN_RATE_TODAY,
      S.BRAVE_WALLET_EARN_YOU_EARN,
      S.BRAVE_WALLET_EARN_YOU_GET,
    ]) {
      expect(screen.queryByText(text)).not.toBeInTheDocument()
    }
  })

  it('tells that a stake stops', async () => {
    await renderPanel(
      createMockStakeTransaction(
        BraveWallet.SolanaStakeInstruction.kDeactivate,
      ),
      STAKING_RATE,
    )
    expect(
      screen.getByText(S.BRAVE_WALLET_EARN_CONFIRM_STOP_TITLE),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(S.BRAVE_WALLET_EARN_YOU_EARN),
    ).not.toBeInTheDocument()
  })

  it('shows the received token in the wallet from then on', async () => {
    const { addUserAsset, approveTransaction } = await renderPanel(deposit)
    await act(async () => screen.getByText('Confirm').click())
    expect(addUserAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        contractAddress: USDC.receipt!.address,
        chainId: BraveWallet.MAINNET_CHAIN_ID,
        decimals: 6,
        isErc20: true,
        symbol: 'aUSDC',
      }),
    )
    expect(approveTransaction).toHaveBeenCalledTimes(1)
  })

  it('never adds a token twice', async () => {
    const { addUserAsset, approveTransaction } = await renderPanel(
      deposit,
      undefined,
      [{ ...mockUSDCoin, contractAddress: USDC.receipt!.address }],
    )
    await act(async () => screen.getByText('Confirm').click())
    expect(addUserAsset).not.toHaveBeenCalled()
    expect(approveTransaction).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['stake', stake],
    ['withdrawal', withdrawal],
  ])('confirms a %s without adding a token', async (_, tx) => {
    const { addUserAsset, approveTransaction } = await renderPanel(
      tx,
      undefined,
      [],
    )
    await act(async () => screen.getByText('Confirm').click())
    expect(addUserAsset).not.toHaveBeenCalled()
    expect(approveTransaction).toHaveBeenCalledTimes(1)
  })
})
