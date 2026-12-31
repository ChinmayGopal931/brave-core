// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { keccakFromString } from 'ethereumjs-util'

// types
import { BraveWallet } from '../constants/types'

// constants
import { MAX_UINT256 } from '../common/constants/magics'

// options
import { EarnOptionId, getEarnOption } from '../options/earn_options'

// utils
import { loadTimeData } from '$web-common/loadTimeData'
import { encodeCall } from './abi_utils'
import {
  getDepositCall,
  getEarnAction,
  getWithdrawCall,
  SELECTORS,
} from './earn_transaction_utils'
import { hexStrToNumberArray, numberArrayToHexStr } from './hex-utils'

// mocks
import { mockAccount } from '../common/constants/mocks'
import { mockUniswapOriginInfo } from '../stories/mock-data/mock-origin-info'
import {
  createMockContractCall,
  createMockStakeTransaction,
  mockValidatorAddress,
} from '../stories/mock-data/mock-transaction-info'

const ADDRESS = mockAccount.address
const OTHER_ADDRESS = '0x2222222222222222222222222222222222222222'
const USDC_ADDRESS = getEarnOption('usdc').assetAddress
const USDT_ADDRESS = getEarnOption('usdt').assetAddress
const DAI_ADDRESS = getEarnOption('dai').assetAddress

const SIGNATURES: Record<keyof typeof SELECTORS, string> = {
  balanceOf: 'balanceOf(address)',
  totalSupply: 'totalSupply()',
  getReserveData: 'getReserveData(address)',
  scaledBalanceOf: 'scaledBalanceOf(address)',
  supply: 'supply(address,uint256,address,uint16)',
  withdraw: 'withdraw(address,uint256,address)',
  getLastFinalizedRequestId: 'getLastFinalizedRequestId()',
  getWithdrawalStatus: 'getWithdrawalStatus(uint256[])',
  isStakingPaused: 'isStakingPaused()',
  sharesOf: 'sharesOf(address)',
  submit: 'submit(address)',
  convertToAssets: 'convertToAssets(uint256)',
  deposit: 'deposit(uint256,address)',
  redeem: 'redeem(uint256,address,address)',
  ssr: 'ssr()',
  withdrawAssets: 'withdraw(uint256,address,address)',
  migrateDaiToSusds: 'migrateDAIToSUSDS(address,uint256)',
}

/** A call of the contract that takes the deposits of a coin. */
const makeCall = (optionId: EarnOptionId, data: string) => ({
  to: getEarnOption(optionId).contractAddress,
  value: '0x0',
  data: hexStrToNumberArray(data),
})

describe('earn_transaction_utils', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('names the functions that the contracts have', () => {
    expect(SELECTORS).toEqual(
      Object.fromEntries(
        Object.entries(SIGNATURES).map(([name, signature]) => [
          name,
          keccakFromString(signature).toString('hex').slice(0, 8),
        ]),
      ),
    )
  })

  describe('getDepositCall', () => {
    it.each([
      ['eth', '1000', `0x${SELECTORS.submit}${'0'.repeat(64)}`],
      [
        'usdc',
        '1000',
        encodeCall(SELECTORS.supply, USDC_ADDRESS, '1000', ADDRESS, '0'),
      ],
      ['usds', '1000', encodeCall(SELECTORS.deposit, '1000', ADDRESS)],
      ['dai', '1000', encodeCall(SELECTORS.migrateDaiToSusds, ADDRESS, '1000')],
    ] as const)('encodes a deposit of %s', (id, amount, data) => {
      const option = getEarnOption(id)
      const call = getDepositCall(option, amount, ADDRESS)
      expect(call.to).toBe(option.contractAddress)
      expect(call.value).toBe(id === 'eth' ? '0x3e8' : '0x0')
      expect(`0x${numberArrayToHexStr(call.data)}`).toBe(data)
    })
  })

  describe('getWithdrawCall', () => {
    it.each([
      ['usdc', encodeCall(SELECTORS.withdraw, USDC_ADDRESS, '5', ADDRESS)],
      ['usds', encodeCall(SELECTORS.withdrawAssets, '5', ADDRESS, ADDRESS)],
    ] as const)('withdraws a part of the %s', (id, data) => {
      expect(getWithdrawCall(getEarnOption(id), '5', ADDRESS, '4')).toEqual(
        makeCall(id, data),
      )
    })

    it.each([
      [
        'usdt',
        encodeCall(SELECTORS.withdraw, USDT_ADDRESS, MAX_UINT256, ADDRESS),
      ],
      ['usds', encodeCall(SELECTORS.redeem, '4', ADDRESS, ADDRESS)],
    ] as const)('withdraws all %s', (id, data) => {
      expect(
        getWithdrawCall(getEarnOption(id), undefined, ADDRESS, '4'),
      ).toEqual(makeCall(id, data))
    })
  })

  describe('getEarnAction', () => {
    it.each(['eth', 'usdc', 'usdt', 'usds', 'dai'] as const)(
      'recognizes a deposit of %s',
      (id) => {
        const option = getEarnOption(id)
        expect(
          getEarnAction(
            createMockContractCall(getDepositCall(option, '1000', ADDRESS)),
          ),
        ).toEqual({ option, type: 'deposit', amount: '1000' })
      },
    )

    it.each(['usdc', 'usdt', 'usds'] as const)(
      'recognizes a withdrawal of %s',
      (id) => {
        const option = getEarnOption(id)
        expect(
          getEarnAction(
            createMockContractCall(getWithdrawCall(option, '7', ADDRESS, '6')),
          ),
        ).toEqual({ option, type: 'withdraw', amount: '7' })
        expect(
          getEarnAction(
            createMockContractCall(
              getWithdrawCall(option, undefined, ADDRESS, '6'),
            ),
          ),
        ).toEqual({ option, type: 'withdraw', amount: undefined })
      },
    )

    it.each([
      [
        'usdc',
        encodeCall(SELECTORS.supply, USDC_ADDRESS, '1', OTHER_ADDRESS, '0'),
      ],
      [
        'usdc',
        encodeCall(SELECTORS.withdraw, USDC_ADDRESS, '1', OTHER_ADDRESS),
      ],
      ['usds', encodeCall(SELECTORS.deposit, '1', OTHER_ADDRESS)],
      [
        'usds',
        encodeCall(SELECTORS.withdrawAssets, '1', OTHER_ADDRESS, ADDRESS),
      ],
      ['usds', encodeCall(SELECTORS.redeem, '1', OTHER_ADDRESS, ADDRESS)],
      ['dai', encodeCall(SELECTORS.migrateDaiToSusds, OTHER_ADDRESS, '1')],
    ] as const)(
      'ignores a call that gives %s to somebody else: %s',
      (id, data) => {
        expect(
          getEarnAction(createMockContractCall(makeCall(id, data))),
        ).toBeUndefined()
      },
    )

    it.each([
      // Aave also takes coins that the wallet doesn't offer there.
      ['usdc', encodeCall(SELECTORS.supply, DAI_ADDRESS, '1', ADDRESS, '0')],
      ['usdc', encodeCall(SELECTORS.withdraw, DAI_ADDRESS, '1', ADDRESS)],
      ['usdc', encodeCall('095ea7b3', ADDRESS, '1')],
      ['usdc', `0x${SELECTORS.supply}`],
      ['dai', encodeCall(SELECTORS.migrateDaiToSusds, ADDRESS)],
      ['usdc', '0x'],
    ] as const)('ignores other and incomplete calls: %s %s', (id, data) => {
      expect(
        getEarnAction(createMockContractCall(makeCall(id, data))),
      ).toBeUndefined()
    })

    it('ignores the same call on another network', () => {
      expect(
        getEarnAction(
          createMockContractCall(
            getDepositCall(getEarnOption('usdc'), '1000', ADDRESS),
            { chainId: BraveWallet.BASE_MAINNET_CHAIN_ID },
          ),
        ),
      ).toBeUndefined()
    })

    it('ignores transactions of a site', () => {
      expect(
        getEarnAction(
          createMockContractCall(
            getDepositCall(getEarnOption('eth'), '1000', ADDRESS),
            { dappOriginInfo: mockUniswapOriginInfo },
          ),
        ),
      ).toBeUndefined()
    })

    it('ignores all transactions if the feature is off', () => {
      jest.spyOn(loadTimeData, 'getBoolean').mockReturnValue(false)
      expect(
        getEarnAction(
          createMockContractCall(
            getDepositCall(getEarnOption('eth'), '1000', ADDRESS),
          ),
        ),
      ).toBeUndefined()
    })

    it('recognizes stake transactions', () => {
      const option = getEarnOption('sol')
      const { SolanaStakeInstruction } = BraveWallet
      expect(
        getEarnAction(
          createMockStakeTransaction(SolanaStakeInstruction.kDelegateStake),
        ),
      ).toEqual({
        option,
        type: 'deposit',
        amount: '3002282880',
        validatorAddress: mockValidatorAddress,
      })
      expect(
        getEarnAction(
          createMockStakeTransaction(SolanaStakeInstruction.kDeactivate),
        ),
      ).toEqual({ option, type: 'stop' })
      // 1.5 SOL
      expect(
        getEarnAction(
          createMockStakeTransaction(
            SolanaStakeInstruction.kWithdraw,
            [0x00, 0x2f, 0x68, 0x59, 0, 0, 0, 0],
          ),
        ),
      ).toEqual({ option, type: 'withdraw', amount: '1500000000' })
    })

    it('ignores a stake that is part of a swap', () => {
      // A server makes this transaction, not the wallet.
      expect(
        getEarnAction({
          ...createMockStakeTransaction(
            BraveWallet.SolanaStakeInstruction.kDelegateStake,
          ),
          txType: BraveWallet.TransactionType.SolanaSwap,
        }),
      ).toBeUndefined()
    })

    it("doesn't take the fee of a stake transaction for a deposit", () => {
      const transaction = createMockStakeTransaction(
        BraveWallet.SolanaStakeInstruction.kDeactivate,
      )
      const { instructions } = transaction.txDataUnion.solanaTxData!
      // The wallet puts this first. It has the same number as kDelegateStake.
      instructions.unshift({
        ...instructions[0],
        programId: BraveWallet.SOLANA_COMPUTE_BUDGET_PROGRAM_ID,
        data: [
          BraveWallet.SolanaComputeBudgetInstruction.kSetComputeUnitLimit,
          0x40,
          0x0d,
          0x03,
          0x00,
        ],
      })
      expect(getEarnAction(transaction)).toEqual({
        option: getEarnOption('sol'),
        type: 'stop',
      })
    })
  })
})
