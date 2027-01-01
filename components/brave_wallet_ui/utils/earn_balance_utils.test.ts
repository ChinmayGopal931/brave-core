// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// options
import { getEarnOption } from '../options/earn_options'

// utils
import {
  areSharesExplained,
  getDepositLimits,
  getEarningAmount,
  parseSolanaStake,
  sumEarnMoves,
} from './earn_balance_utils'
import { RAY } from './earn_rate_utils'

// mocks
import {
  createMockEarnLog,
  createMockStake,
} from '../stories/mock-data/mock-earn'

const ADDRESS = '0x1111111111111111111111111111111111111111'
const OTHER_ADDRESS = '0x2222222222222222222222222222222222222222'
const VALIDATOR = 'Voter11111111111111111111111111111111111111'
const NEVER = '18446744073709551615'

describe('earn_balance_utils', () => {
  describe('getDepositLimits', () => {
    it('keeps what the network costs', () => {
      const option = getEarnOption('eth')
      expect(getDepositLimits(option, {}, '5000000000000000')).toEqual({
        min: BigInt(0),
        max: BigInt('3000000000000000'),
        isNearlyFull: false,
      })
      expect(getDepositLimits(option, {}, '1999999999999999').max).toBe(
        BigInt(0),
      )
    })

    it('keeps the deposit for the stake account', () => {
      const rate = {
        staking: {
          validators: [],
          secondsUntilNextEpoch: 0,
          minimumStake: '1000000000',
          accountDeposit: '2282880',
        },
      }
      expect(
        getDepositLimits(getEarnOption('sol'), rate, '3007282880'),
      ).toEqual({
        min: BigInt(1_000_000_000),
        max: BigInt(3_000_000_000),
        isNearlyFull: false,
      })
    })

    it.each([
      ['4', '4', true],
      ['5', '5', false],
      ['9', '5', false],
      ['0', '0', true],
    ])(
      'takes at most %s if the place has no more room',
      (room, max, isFull) => {
        expect(getDepositLimits(getEarnOption('usdc'), { room }, '5')).toEqual({
          min: BigInt(0),
          max: BigInt(max),
          isNearlyFull: isFull,
        })
      },
    )

    it('allows nothing until the balance is known', () => {
      expect(getDepositLimits(getEarnOption('usdc')).max).toBe(BigInt(0))
    })
  })

  describe('getEarningAmount', () => {
    const stakes = [
      createMockStake('starting', '1000'),
      createMockStake('earning', '200'),
      createMockStake('stopping', '30'),
      createMockStake('stopped', '4'),
    ]

    it('only counts the stakes in the given states', () => {
      const balance = { deposited: '1234', stakes }
      expect(getEarningAmount(balance, ['earning', 'stopping'])).toBe('230')
      expect(getEarningAmount(balance, ['earning'])).toBe('200')
      expect(
        getEarningAmount({ ...balance, stakes: stakes.slice(3) }, ['earning']),
      ).toBe('0')
    })

    it('counts all of a deposit that has no stakes', () => {
      expect(
        getEarningAmount({ deposited: '1234', stakes: [] }, ['earning']),
      ).toBe('1234')
    })
  })

  describe('sumEarnMoves', () => {
    const usdcReceipt = getEarnOption('usdc').receipt!.address
    const susds = getEarnOption('usds').receipt!.address
    const steth = getEarnOption('eth').receipt!.address
    const AAVE_MINT = 'Mint(address,address,uint256,uint256,uint256)'
    const AAVE_BURN = 'Burn(address,address,uint256,uint256,uint256)'
    const VAULT_DEPOSIT = 'Deposit(address,address,uint256,uint256)'
    const VAULT_WITHDRAW = 'Withdraw(address,address,address,uint256,uint256)'
    const TRANSFER = 'Transfer(address,address,uint256)'
    const NOBODY = '0x0000000000000000000000000000000000000000'
    const NOTHING = { amount: BigInt(0), shares: BigInt(0) }

    it('adds up what went into Aave and out of it', () => {
      const deposit = createMockEarnLog(
        usdcReceipt,
        AAVE_MINT,
        [ADDRESS, ADDRESS],
        '99999999',
        '0',
        '1199015383770236635628402849',
      )
      const withdrawal = createMockEarnLog(
        usdcReceipt,
        AAVE_BURN,
        [ADDRESS, ADDRESS],
        '39999999',
        '1',
        '1199015395629638723319488162',
      )
      const rest = createMockEarnLog(
        usdcReceipt,
        AAVE_BURN,
        [ADDRESS, ADDRESS],
        '60000000',
        '0',
        '1199015398265061512528948860',
      )
      expect(sumEarnMoves(usdcReceipt, ADDRESS, [deposit]).amount).toBe(
        BigInt(99999999),
      )
      const total = sumEarnMoves(usdcReceipt, ADDRESS, [
        deposit,
        withdrawal,
        rest,
      ])
      expect(total.amount).toBe(BigInt(-1))
      expect(areSharesExplained(BigInt(0), total, 3)).toBe(true)
    })

    it('counts a withdrawal that is smaller than the interest', () => {
      const { amount } = sumEarnMoves(usdcReceipt, ADDRESS, [
        createMockEarnLog(
          usdcReceipt,
          AAVE_MINT,
          [ADDRESS, ADDRESS],
          '570800361945',
          '570840361946',
          '1184200849151110463157566931',
        ),
      ])
      expect(amount).toBe(BigInt(-40000001))
    })

    it('adds up what went into the savings of Sky and out of them', () => {
      const total = sumEarnMoves(susds, ADDRESS, [
        createMockEarnLog(
          susds,
          VAULT_DEPOSIT,
          [ADDRESS, ADDRESS],
          '100000000000000000000',
          '89159857977757696050',
        ),
        createMockEarnLog(
          susds,
          VAULT_WITHDRAW,
          [ADDRESS, ADDRESS, ADDRESS],
          '40000000000000000000',
          '35663942980214769118',
        ),
      ])
      expect(total).toEqual({
        amount: BigInt('60000000000000000000'),
        shares: BigInt('53495914997542926932'),
      })
    })

    it('counts stETH that came in and went out', () => {
      const makeLogs = (accounts: string[], amount: string, shares: string) => [
        createMockEarnLog(steth, TRANSFER, accounts, amount),
        createMockEarnLog(
          steth,
          'TransferShares(address,address,uint256)',
          accounts,
          shares,
        ),
      ]
      expect(
        sumEarnMoves(steth, ADDRESS, [
          ...makeLogs([NOBODY, ADDRESS], '3000', '2400'),
          ...makeLogs([ADDRESS, OTHER_ADDRESS], '1000', '800'),
          ...makeLogs([NOBODY, OTHER_ADDRESS], '5000', '4000'),
        ]),
      ).toEqual({ amount: BigInt(2000), shares: BigInt(1600) })
    })

    it('ignores other contracts', () => {
      expect(
        sumEarnMoves(susds, ADDRESS, [
          createMockEarnLog(
            OTHER_ADDRESS,
            VAULT_DEPOSIT,
            [ADDRESS, ADDRESS],
            '5',
            '5',
          ),
        ]),
      ).toEqual(NOTHING)
    })

    it.each([
      [usdcReceipt, AAVE_MINT, [ADDRESS, OTHER_ADDRESS]],
      [usdcReceipt, AAVE_BURN, [OTHER_ADDRESS, ADDRESS]],
      [susds, VAULT_DEPOSIT, [ADDRESS, OTHER_ADDRESS]],
      [susds, VAULT_WITHDRAW, [ADDRESS, ADDRESS, OTHER_ADDRESS]],
    ])(
      'ignores what changes the deposit of somebody else: %s %s',
      (address, event, accounts) => {
        expect(
          sumEarnMoves(address, ADDRESS, [
            createMockEarnLog(address, event, accounts, '5', '0', `${RAY}`),
          ]),
        ).toEqual(NOTHING)
      },
    )

    it.each([
      ['Aave', usdcReceipt],
      ['Sky', susds],
    ])("doesn't count a deposit into %s twice", (_, address) => {
      // The token of the place moves too.
      expect(
        sumEarnMoves(address, ADDRESS, [
          createMockEarnLog(address, TRANSFER, [NOBODY, ADDRESS], '5'),
        ]),
      ).toEqual(NOTHING)
    })
  })

  describe('areSharesExplained', () => {
    it('tolerates rounding only', () => {
      const move = { amount: BigInt(100), shares: BigInt(80) }
      expect(areSharesExplained(BigInt(82), move, 1)).toBe(true)
      expect(areSharesExplained(BigInt(78), move, 1)).toBe(true)
      expect(areSharesExplained(BigInt(83), move, 1)).toBe(false)
      expect(areSharesExplained(BigInt(40), move, 1)).toBe(false)
    })
  })

  describe('parseSolanaStake', () => {
    it.each([
      [NEVER, NEVER, 'earning'],
      ['99', NEVER, 'earning'],
      ['100', NEVER, 'starting'],
      ['99', '100', 'stopping'],
      ['98', '99', 'stopped'],
      ['100', '100', 'stopped'],
    ])(
      'reads a stake from epoch %s to %s as %s in epoch 100',
      (activationEpoch, deactivationEpoch, state) => {
        expect(
          parseSolanaStake(
            {
              pubkey: 'stake',
              account: {
                lamports: 1_000_000_000,
                data: {
                  parsed: {
                    info: {
                      stake: {
                        delegation: {
                          activationEpoch,
                          deactivationEpoch,
                          voter: VALIDATOR,
                        },
                      },
                    },
                  },
                },
              },
            },
            100,
          ),
        ).toEqual({
          address: 'stake',
          lamports: '1000000000',
          validatorAddress: VALIDATOR,
          state,
        })
      },
    )

    it('reads an account that was never delegated', () => {
      expect(
        parseSolanaStake(
          {
            pubkey: 'stake',
            account: {
              lamports: 5,
              data: { parsed: { info: { stake: null } } },
            },
          },
          100,
        ).state,
      ).toBe('stopped')
    })
  })
})
