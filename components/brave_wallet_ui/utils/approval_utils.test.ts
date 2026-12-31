// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// mocks
import { mockAccount } from '../common/constants/mocks'
import { mockUSDCoin } from '../stories/mock-data/mock-asset-options'

// constants
import { MAX_UINT256 } from '../common/constants/magics'

// types
import { BraveWallet } from '../constants/types'

// utils
import {
  formatTokenAmount,
  getAddressFromTopic,
  getAmountAtRisk,
  getDelegationContract,
  getTokenApprovalKey,
  groupTokenApprovals,
  isUnlimitedAllowance,
  isUnsearchedNetwork,
  mergeTokenApprovals,
  sumFiatAtRisk,
  TokenApproval,
} from './approval_utils'

const makeApproval = (approval: Partial<TokenApproval>): TokenApproval => ({
  accountId: mockAccount.accountId,
  chainId: '0x1',
  tokenAddress: '0xAAAA',
  spenderAddress: '0xBBBB',
  allowance: '0x64',
  balance: '0x32',
  ...approval,
})

const makeSolanaDelegate = (tokenAccount: string) =>
  ({ tokenAccount }) as BraveWallet.SolanaTokenDelegate

describe('isUnsearchedNetwork', () => {
  it('finds Ethereum networks that the wallet cannot search', () => {
    const { ETH, SOL } = BraveWallet.CoinType
    expect(isUnsearchedNetwork({ chainId: '0x1', coin: ETH })).toBe(false)
    expect(
      isUnsearchedNetwork({
        chainId: BraveWallet.NEON_EVM_MAINNET_CHAIN_ID,
        coin: ETH,
      }),
    ).toBe(true)
    expect(
      isUnsearchedNetwork({ chainId: BraveWallet.SOLANA_MAINNET, coin: SOL }),
    ).toBe(false)
  })
})

describe('getAddressFromTopic', () => {
  it('removes the padding', () => {
    expect(
      getAddressFromTopic(
        '0x0000000000000000000000001231deb6f5749ef6ce6943a275a1d3e7486f4eae',
      ),
    ).toBe('0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae')
  })
})

describe('getTokenApprovalKey', () => {
  it('ignores the case of addresses', () => {
    expect(getTokenApprovalKey(makeApproval({}))).toBe(
      getTokenApprovalKey(
        makeApproval({ tokenAddress: '0xaaaa', spenderAddress: '0xbbbb' }),
      ),
    )
  })

  it('keeps case-sensitive Solana delegates in separate revoke groups', () => {
    const approvals = ['DrG', 'Drg'].map((spenderAddress) =>
      makeApproval({
        spenderAddress,
        solanaDelegate: makeSolanaDelegate('same'),
      }),
    )
    expect(getTokenApprovalKey(approvals[0])).not.toBe(
      getTokenApprovalKey(approvals[1]),
    )
    expect(groupTokenApprovals(approvals, 'spenderAddress')).toHaveLength(2)
  })

  it('tells the token accounts on Solana apart', () => {
    expect(
      getTokenApprovalKey(
        makeApproval({ solanaDelegate: makeSolanaDelegate('first') }),
      ),
    ).not.toBe(
      getTokenApprovalKey(
        makeApproval({ solanaDelegate: makeSolanaDelegate('second') }),
      ),
    )
  })
})

describe('isUnlimitedAllowance', () => {
  it('recognizes the largest amounts of a token', () => {
    expect(isUnlimitedAllowance({ allowance: MAX_UINT256 })).toBe(true)
    // An amount that was used a bit already.
    expect(
      isUnlimitedAllowance({ allowance: '0x' + 'f'.repeat(56) + '00000000' }),
    ).toBe(true)
    // The largest amounts that fit in 96 and in 160 bits.
    expect(isUnlimitedAllowance({ allowance: '0x' + 'f'.repeat(24) })).toBe(
      true,
    )
    expect(isUnlimitedAllowance({ allowance: '0x' + 'f'.repeat(40) })).toBe(
      true,
    )
    expect(isUnlimitedAllowance({ allowance: '0x' + 'f'.repeat(25) })).toBe(
      false,
    )
    expect(isUnlimitedAllowance({ allowance: '0x64' })).toBe(false)
  })

  it('knows the largest amount on Solana', () => {
    const solanaDelegate = {} as BraveWallet.SolanaTokenDelegate
    const allowance = '18446744073709551615'
    expect(isUnlimitedAllowance({ allowance, solanaDelegate })).toBe(true)
    expect(isUnlimitedAllowance({ allowance })).toBe(false)
    expect(
      isUnlimitedAllowance({ allowance: '50000000000', solanaDelegate }),
    ).toBe(false)
  })
})

describe('getAmountAtRisk', () => {
  it('returns the smaller one of allowance and balance', () => {
    expect(getAmountAtRisk({ allowance: '0x64', balance: '0x32' })).toBe('0x32')
    expect(getAmountAtRisk({ allowance: '0x32', balance: '0x64' })).toBe('0x32')
    expect(getAmountAtRisk({ allowance: MAX_UINT256, balance: '0x0' })).toBe(
      '0x0',
    )
    expect(getAmountAtRisk({ allowance: '0x64', balance: '' })).toBe('')
  })
})

describe('formatTokenAmount', () => {
  it('leaves out what is unknown', () => {
    expect(formatTokenAmount('0x1e8480', 6, 'USDC')).toBe('2 USDC')
    expect(formatTokenAmount('0x1e8480', undefined, 'USDC')).toBe('USDC')
    expect(formatTokenAmount('0x1e8480', 0, 'USDC')).toBe('USDC')
    expect(formatTokenAmount('', 6, 'USDC')).toBe('USDC')
  })
})

describe('sumFiatAtRisk', () => {
  const spotPrices: BraveWallet.AssetPrice[] = [
    {
      chainId: mockUSDCoin.chainId,
      address: mockUSDCoin.contractAddress,
      coin: mockUSDCoin.coin,
      price: '1',
      percentageChange24h: '0',
      cacheStatus: BraveWallet.Gate3CacheStatus.kHit,
      source: BraveWallet.AssetPriceSource.kCoingecko,
      vsCurrency: 'usd',
    },
  ]
  const unknownToken = { ...mockUSDCoin, contractAddress: '0xEEEE' }

  const getSum = (amounts: Parameters<typeof sumFiatAtRisk>[0]) => {
    const { sum, isExact } = sumFiatAtRisk(amounts, spotPrices)
    return { sum: sum.format(), isExact }
  }

  it('adds up amounts', () => {
    expect(
      getSum([
        { token: mockUSDCoin, value: '2000000' },
        { token: mockUSDCoin, value: '500000' },
      ]),
    ).toEqual({ sum: '2.5', isExact: true })
    expect(getSum([])).toEqual({ sum: '0', isExact: true })
  })

  it('tells if an amount is missing in the sum', () => {
    const usdc = { token: mockUSDCoin, value: '2000000' }
    const sum = { sum: '2', isExact: false }
    // No token, no price, no balance.
    expect(getSum([usdc, { value: '1' }])).toEqual(sum)
    expect(getSum([usdc, { token: unknownToken, value: '1' }])).toEqual(sum)
    expect(getSum([usdc, { token: mockUSDCoin, value: '' }])).toEqual(sum)
    expect(sumFiatAtRisk([usdc], undefined).isExact).toBe(false)
  })

  it('needs no price if there is nothing to take', () => {
    expect(
      getSum([{ value: '0x0' }, { token: unknownToken, value: '0' }]),
    ).toEqual({ sum: '0', isExact: true })
  })
})

describe('mergeTokenApprovals', () => {
  it('adds up the allowances of a token', () => {
    const otherToken = makeApproval({ tokenAddress: '0xDDDD' })
    expect(
      mergeTokenApprovals([
        makeApproval({ allowance: '0x10' }),
        otherToken,
        makeApproval({ allowance: '0x20', spenderAddress: '0xCCCC' }),
      ]),
    ).toEqual([
      makeApproval({ allowance: '0x30', spenderAddress: '0xCCCC' }),
      otherToken,
    ])
  })

  it('keeps a balance that is only known for one approval', () => {
    const unknownBalance = makeApproval({
      balance: '',
      spenderAddress: '0xCCCC',
    })
    for (const approvals of [
      [makeApproval({}), unknownBalance],
      [unknownBalance, makeApproval({})],
    ]) {
      expect(mergeTokenApprovals(approvals)).toMatchObject([
        { allowance: '0xc8', balance: '0x32' },
      ])
    }
  })

  it('keeps token accounts on Solana, which have their own balance', () => {
    const approvals = ['first', 'second'].map((tokenAccount) =>
      makeApproval({ solanaDelegate: makeSolanaDelegate(tokenAccount) }),
    )
    expect(mergeTokenApprovals(approvals)).toEqual(approvals)
  })
})

describe('groupTokenApprovals', () => {
  const usdcForSpender1 = makeApproval({ tokenAddress: '0xA1' })
  const daiForSpender1 = makeApproval({
    tokenAddress: '0xA2',
    spenderAddress: '0xbbbb',
  })
  const usdcForSpender2 = makeApproval({
    tokenAddress: '0xa1',
    spenderAddress: '0xCCCC',
  })
  const usdcOnBase = makeApproval({ tokenAddress: '0xA1', chainId: '0x2105' })
  const approvals = [
    usdcForSpender1,
    daiForSpender1,
    usdcForSpender2,
    usdcOnBase,
  ]

  it('groups by spender', () => {
    expect(groupTokenApprovals(approvals, 'spenderAddress')).toEqual([
      { key: '0x1_0xbbbb', approvals: [usdcForSpender1, daiForSpender1] },
      { key: '0x1_0xcccc', approvals: [usdcForSpender2] },
      { key: '0x2105_0xbbbb', approvals: [usdcOnBase] },
    ])
  })

  it('groups by token', () => {
    expect(groupTokenApprovals(approvals, 'tokenAddress')).toEqual([
      { key: '0x1_0xa1', approvals: [usdcForSpender1, usdcForSpender2] },
      { key: '0x1_0xa2', approvals: [daiForSpender1] },
      { key: '0x2105_0xa1', approvals: [usdcOnBase] },
    ])
  })
})

describe('getDelegationContract', () => {
  it('recognizes an account that acts through a contract', () => {
    expect(
      getDelegationContract('0xef01001231deb6f5749ef6ce6943a275a1d3e7486f4eae'),
    ).toBe('0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae')
  })

  it('ignores contracts and normal accounts', () => {
    expect(getDelegationContract('0x6080604052')).toBe(undefined)
    expect(getDelegationContract('0x')).toBe(undefined)
  })
})
