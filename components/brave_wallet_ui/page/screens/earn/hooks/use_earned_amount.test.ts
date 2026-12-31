// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'
import type { EarnBalance, EarnLog } from '$wallet/utils/earn_balance_utils'
import type { EarnCall } from '$wallet/utils/earn_transaction_utils'

// options
import { EarnOptionId, getEarnOption } from '$wallet/options/earn_options'

// utils
import { getAPIProxy } from '../../../../common/async/bridge'
import { getDepositCall } from '$wallet/utils/earn_transaction_utils'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import {
  createMockEarnBalance,
  createMockEarnLog,
  createMockStake,
} from '$wallet/stories/mock-data/mock-earn'
import {
  createMockContractCall,
  createMockStakeTransaction,
  mockETHSwapTransaction,
} from '$wallet/stories/mock-data/mock-transaction-info'

// hooks
import { useEarnedAmount } from './use_earned_amount'

const { SolanaStakeInstruction, TransactionStatus } = BraveWallet

const OWNER = mockAccount.address
const OTHER_ADDRESS = '0x2222222222222222222222222222222222222222'
const NOBODY = '0x0000000000000000000000000000000000000000'
const STETH = getEarnOption('eth').contractAddress
const SUSDS = getEarnOption('usds').contractAddress

/** The events of the transactions, by the hash of a transaction. */
type Logs = Record<string, EarnLog[]>

/** The balance is the one after the transactions. */
const getEarned = async (
  optionId: EarnOptionId,
  balance: Partial<EarnBalance>,
  transactions: SerializableTransactionInfo[],
  logs: Logs = {},
) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      transactionInfos: transactions.map(deserializeTransaction),
    },
  )
  const { jsonRpcService } = getAPIProxy()
  jsonRpcService.readFromNetwork = jest.fn(
    async (
      _chainId: string,
      _coin: number,
      _method: string,
      params: string,
    ) => {
      const [hash] = JSON.parse(params)
      return {
        errorMessage: hash in logs ? '' : 'Unknown transaction',
        result: JSON.stringify({ logs: logs[hash] }),
      }
    },
  )
  const { result } = await act(async () =>
    renderHook(
      () =>
        useEarnedAmount(
          getEarnOption(optionId),
          createMockEarnBalance(optionId, balance),
        ),
      renderHookOptionsWithMockStore(store),
    ),
  )
  return result.current
}

const makeTransaction = (
  txHash: string,
  call: EarnCall,
  overrides?: Partial<SerializableTransactionInfo>,
) =>
  createMockContractCall(call, {
    id: txHash,
    txHash,
    txStatus: TransactionStatus.Confirmed,
    ...overrides,
  })

const makeDeposit = (
  txHash: string,
  optionId: EarnOptionId,
  amount: string,
  txStatus = TransactionStatus.Confirmed,
) =>
  makeTransaction(
    txHash,
    getDepositCall(getEarnOption(optionId), amount, OWNER),
    { txStatus },
  )

const makeSkyLog = (amount: string, shares: string) =>
  createMockEarnLog(
    SUSDS,
    'Deposit(address,address,uint256,uint256)',
    [OWNER, OWNER],
    amount,
    shares,
  )

const makeLidoLogs = (accounts: string[], amount: string, shares: string) => [
  createMockEarnLog(
    STETH,
    'Transfer(address,address,uint256)',
    accounts,
    amount,
  ),
  createMockEarnLog(
    STETH,
    'TransferShares(address,address,uint256)',
    accounts,
    shares,
  ),
]

const makeStakeTransaction = (
  instruction: BraveWallet.SolanaStakeInstruction,
  stakeAddress: string,
  txStatus = TransactionStatus.Confirmed,
): SerializableTransactionInfo => {
  const tx = createMockStakeTransaction(instruction)
  return {
    ...tx,
    id: `${stakeAddress} ${instruction}`,
    txDataUnion: {
      solanaTxData: {
        ...tx.txDataUnion.solanaTxData!,
        toWalletAddress: stakeAddress,
      },
    },
    txStatus,
  }
}

describe('useEarnedAmount', () => {
  it('is what the deposit is worth beyond what was put in', async () => {
    expect(
      await getEarned(
        'usds',
        { deposited: '155', shares: '135' },
        [
          makeDeposit('USDS', 'usds', '100'),
          // DAI becomes the same deposit.
          makeDeposit('DAI', 'dai', '50'),
          // The network doesn't know these.
          makeDeposit('pending', 'usds', '7', TransactionStatus.Submitted),
          makeDeposit('other place', 'usdc', '7'),
        ],
        { USDS: [makeSkyLog('100', '90')], DAI: [makeSkyLog('50', '45')] },
      ),
    ).toBe('5')
  })

  it.each([
    [
      'bought',
      { deposited: '1110', shares: '880' },
      [OTHER_ADDRESS, OWNER],
      OTHER_ADDRESS,
      { ...mockETHSwapTransaction.swapInfo!, destinationTokenAddress: STETH },
    ],
    [
      'swapped away',
      { deposited: '910', shares: '720' },
      [OWNER, OTHER_ADDRESS],
      OTHER_ADDRESS,
      { ...mockETHSwapTransaction.swapInfo!, sourceTokenAddress: STETH },
    ],
    [
      'sent away',
      { deposited: '910', shares: '720' },
      [OWNER, OTHER_ADDRESS],
      STETH,
      undefined,
    ],
  ])(
    "doesn't mistake stETH that was %s for earnings",
    async (_, balance, accounts, to, swapInfo) => {
      expect(
        await getEarned(
          'eth',
          balance,
          [
            makeDeposit('deposit', 'eth', '1000'),
            makeTransaction(
              'move',
              { to, value: '0x0', data: [] },
              { swapInfo },
            ),
          ],
          {
            deposit: makeLidoLogs([NOBODY, OWNER], '1000', '800'),
            move: makeLidoLogs(accounts, '100', '80'),
          },
        ),
      ).toBe('10')
    },
  )

  it.each([
    ['the wallet made no deposit', { deposited: '105', shares: '90' }, 0],
    ['shares came from elsewhere', { deposited: '110', shares: '95' }, 1],
    [
      'there are too many transactions',
      { deposited: '5105', shares: '4590' },
      51,
    ],
    ['nothing was earned yet', { deposited: '100', shares: '90' }, 1],
    ['the deposit was rounded down', { deposited: '99', shares: '90' }, 1],
  ])('is unknown if %s', async (_, balance, count) => {
    const hashes = Array.from({ length: count }, (_, index) => `${index}`)
    expect(
      await getEarned(
        'usds',
        balance,
        hashes.map((hash) => makeDeposit(hash, 'usds', '100')),
        Object.fromEntries(
          hashes.map((hash) => [hash, [makeSkyLog('100', '90')]]),
        ),
      ),
    ).toBeUndefined()
  })

  describe('with SOL', () => {
    // Every transaction puts 3002282880 lamports into a stake.
    const stake = createMockStake('stopping', '3002282887')
    const otherStake = createMockStake('earning', '3002282889')
    const deposit = makeStakeTransaction(
      SolanaStakeInstruction.kDelegateStake,
      stake.address,
    )

    it('is what the stakes are worth beyond what was put in', async () => {
      expect(
        await getEarned(
          'sol',
          { deposited: '1', stakes: [stake, otherStake] },
          [
            makeStakeTransaction(
              SolanaStakeInstruction.kDeactivate,
              stake.address,
            ),
            deposit,
            makeStakeTransaction(
              SolanaStakeInstruction.kDelegateStake,
              otherStake.address,
            ),
          ],
        ),
      ).toBe('16')
    })

    it.each([
      ['was made elsewhere', []],
      [
        'is not confirmed',
        [
          makeStakeTransaction(
            SolanaStakeInstruction.kDelegateStake,
            otherStake.address,
            TransactionStatus.Submitted,
          ),
        ],
      ],
    ])('is unknown if a stake %s', async (_, others) => {
      expect(
        await getEarned(
          'sol',
          { deposited: '1', stakes: [stake, otherStake] },
          [deposit, ...others],
        ),
      ).toBeUndefined()
    })
  })
})
