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
import type { WalletApiDataOverrides } from '$wallet/constants/testing_types'
import type { EarnRate } from '$wallet/utils/earn_rate_utils'

// options
import { EarnOptionId, getEarnOption } from '$wallet/options/earn_options'

// utils
import { getAPIProxy } from '../async/bridge'
import { getDepositCall } from '$wallet/utils/earn_transaction_utils'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// queries
import { getEarnRate, getSolanaRate } from '../slices/endpoints/earn/earn_rates'

// mocks
import {
  mockAccount,
  mockEthAccount,
  mockSolanaAccount,
} from '../constants/mocks'
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockBNBChainNetwork,
  mockEthMainnet,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'
import {
  createMockContractCall,
  createMockStakeTransaction,
  mockETHSwapTransaction,
} from '$wallet/stories/mock-data/mock-transaction-info'

// hooks
import {
  useEarnBalances,
  useEarnFiat,
  useEarnRate,
  useEarnRates,
  usePendingEarnAccounts,
} from './use_earn'

jest.mock('../slices/endpoints/earn/earn_rates')

const { TransactionStatus } = BraveWallet

const USDC_ADDRESS = getEarnOption('usdc').assetAddress

const RATES: Record<EarnOptionId, EarnRate> = {
  eth: { perYear: 0.01, isOpen: true },
  sol: { perYear: 0.02, isOpen: true },
  usdc: { perYear: 0.03, isOpen: true },
  usdt: { perYear: 0.04, isOpen: true },
  usds: { perYear: 0.05, isOpen: true },
  dai: { perYear: 0.06, isOpen: true },
}

const render = async <Result>(
  hook: () => Result,
  apiOverrides?: WalletApiDataOverrides,
  mockApi?: (api: ReturnType<typeof getAPIProxy>) => void,
) => {
  const store = createMockStore({}, apiOverrides)
  mockApi?.(getAPIProxy())
  const { result } = await act(async () =>
    renderHook(hook, renderHookOptionsWithMockStore(store)),
  )
  return result.current
}

describe('use_earn', () => {
  beforeEach(() => {
    jest.mocked(getEarnRate).mockImplementation(async (_, { id }) => RATES[id])
    jest.mocked(getSolanaRate).mockResolvedValue(RATES.sol)
  })

  it('values every coin with its own price', async () => {
    const prices = [
      { network: mockBNBChainNetwork, address: '', price: '600' },
      { network: mockEthMainnet, address: '', price: '2000' },
      { network: mockEthMainnet, address: USDC_ADDRESS, price: '0.99' },
      { network: mockSolanaMainnetNetwork, address: '', price: '150' },
    ]
    const { getFiat } = await render(
      useEarnFiat,
      {
        networks: [
          mockBNBChainNetwork,
          mockEthMainnet,
          mockSolanaMainnetNetwork,
        ],
        blockchainTokens: [
          {
            ...mockUSDCoin,
            chainId: mockEthMainnet.chainId,
            contractAddress: USDC_ADDRESS,
          },
        ],
        // The user removed ETH from the list.
        userAssets: [
          {
            ...mockUSDCoin,
            chainId: mockEthMainnet.chainId,
            contractAddress: getEarnOption('usdt').assetAddress,
          },
        ],
      },
      ({ assetRatioService }) => {
        const { getPrice } = assetRatioService
        assetRatioService.getPrice = async (requests, vsCurrency) => {
          const { success, values } = await getPrice(requests, vsCurrency)
          return {
            success,
            values: values.flatMap((value) => {
              const known = prices.find(
                ({ address, network }) =>
                  network.chainId === value.chainId
                  && address === value.address,
              )
              return known ? { ...value, price: known.price } : []
            }),
          }
        }
      },
    )
    expect(getFiat('eth', '3000000000000000000')?.toNumber()).toBe(6000)
    expect(getFiat('sol', '2000000000')?.toNumber()).toBe(300)
    expect(getFiat('usdc', '100000000')?.toNumber()).toBe(99)
    // Neither a coin without a price nor an unknown coin is worth nothing.
    expect(getFiat('usdt', '100000000')).toBeUndefined()
    expect(getFiat('dai', '100000000')).toBeUndefined()
  })

  it.each([
    ['usdt', ['usdc', 'usdt']],
    ['eth', ['eth']],
    ['dai', ['usds', 'dai']],
    ['sol', ['sol']],
    [undefined, []],
  ] as const)('only asks the place where %s earns', async (id, asked) => {
    const { rate } = await render(() => useEarnRate(id && getEarnOption(id)))
    expect(rate).toBe(id && RATES[id])
    expect([
      ...jest.mocked(getEarnRate).mock.calls.map(([, option]) => option.id),
      ...jest.mocked(getSolanaRate).mock.calls.map(() => 'sol'),
    ]).toEqual(asked)
  })

  it('gets the rates of all coins', async () => {
    expect(await render(useEarnRates)).toEqual(RATES)
  })

  it('tells that balances are missing if there is no answer', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { balances, isIncomplete } = await render(
      useEarnBalances,
      undefined,
      ({ keyringService }) => {
        keyringService.getAllAccounts = jest.fn().mockRejectedValue('No answer')
      },
    )
    expect(balances).toEqual([])
    expect(isIncomplete).toBe(true)
  })

  describe('usePendingEarnAccounts', () => {
    const isPending = (
      tx: SerializableTransactionInfo,
      txStatus: BraveWallet.TransactionStatus,
      optionId?: EarnOptionId,
      accountKey?: string,
    ) =>
      render(
        () =>
          usePendingEarnAccounts(
            optionId && getEarnOption(optionId),
            accountKey,
          ).size > 0,
        {
          accountInfos: [mockAccount, mockEthAccount, mockSolanaAccount],
          transactionInfos: [deserializeTransaction({ ...tx, txStatus })],
        },
      )

    const makeDeposit = (optionId: EarnOptionId) =>
      optionId === 'sol'
        ? createMockStakeTransaction(
            BraveWallet.SolanaStakeInstruction.kDelegateStake,
          )
        : createMockContractCall(
            getDepositCall(getEarnOption(optionId), '1', mockAccount.address),
          )

    it.each([
      ['Unapproved', false],
      ['Approved', true],
      ['Signed', true],
      ['Submitted', true],
      ['Confirmed', false],
      ['Error', false],
    ] as const)(
      'knows if a deposit is on its way: %s',
      async (status, expected) => {
        expect(
          await isPending(makeDeposit('usdc'), TransactionStatus[status]),
        ).toBe(expected)
      },
    )

    it.each([
      ['usdc', 'usdc', true],
      ['usdc', 'usdt', false],
      ['usdc', 'sol', false],
      // DAI becomes a deposit of USDS.
      ['dai', 'usds', true],
      ['sol', 'sol', true],
      ['sol', 'eth', false],
    ] as const)(
      'knows if a deposit of %s changes the one of %s',
      async (id, otherId, expected) => {
        expect(
          await isPending(
            makeDeposit(id),
            TransactionStatus.Submitted,
            otherId,
          ),
        ).toBe(expected)
      },
    )

    it.each([
      ['usdc', 'usdc'],
      ['dai', 'usds'],
    ] as const)('only blocks %s for the same account', async (id, optionId) => {
      const pendingFor = (accountKey: string) =>
        isPending(
          makeDeposit(id),
          TransactionStatus.Submitted,
          optionId,
          accountKey,
        )
      expect(await pendingFor(mockEthAccount.accountId.uniqueKey)).toBe(false)
      expect(await pendingFor(mockAccount.accountId.uniqueKey)).toBe(true)
    })

    it('ignores other transactions', async () => {
      expect(
        await isPending(
          createMockContractCall({
            to: mockETHSwapTransaction.effectiveRecipient ?? '',
            value: '0x1',
            data: [],
          }),
          TransactionStatus.Submitted,
        ),
      ).toBe(false)
    })
  })
})
