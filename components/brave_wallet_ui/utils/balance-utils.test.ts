// Copyright (c) 2022 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// you can obtain one at https://mozilla.org/MPL/2.0/.

import {
  createEmptyTokenBalancesRegistry,
  getBalance,
  getPercentAmount,
  parseTokenBalance,
  setBalance,
  sortTokensByBalance,
} from './balance-utils'
import { getAssetIdKey } from './asset-utils'

// types
import { BraveWallet } from '../constants/types'

// mocks
import { mockAccount } from '../common/constants/mocks'
import {
  mockAlgorandErc20Token,
  mockBasicAttentionToken,
  mockBinanceCoinErc20Token,
  mockERC20Token,
  mockEthToken,
  mockUSDCoin,
  mockZrxErc20Token,
} from '../stories/mock-data/mock-asset-options'

describe('getBalance', () => {
  it('gets a balance of a token for a given account', () => {
    const tokenBalancesRegistry = createEmptyTokenBalancesRegistry()
    setBalance({
      accountId: mockAccount.accountId,
      chainId: mockBasicAttentionToken.chainId,
      contractAddress: mockBasicAttentionToken.contractAddress.toLowerCase(),
      balance: '123',
      tokenBalancesRegistry,
      coinType: mockBasicAttentionToken.coin,
      tokenId: '',
      zcashTokenType: BraveWallet.ZCashTokenType.kNone,
    })

    expect(
      getBalance(
        mockAccount.accountId,
        mockBasicAttentionToken,
        tokenBalancesRegistry,
      ),
    ).toBe('123')
  })

  it('returns zero balance if address is unknown', () => {
    const tokenBalancesRegistry = createEmptyTokenBalancesRegistry()
    setBalance({
      accountId: { uniqueKey: '0xdeadbeef' },
      chainId: mockBasicAttentionToken.chainId,
      contractAddress: mockBasicAttentionToken.contractAddress.toLowerCase(),
      balance: '123',
      tokenBalancesRegistry,
      coinType: mockBasicAttentionToken.coin,
      tokenId: '',
      zcashTokenType: BraveWallet.ZCashTokenType.kNone,
    })

    expect(
      getBalance(
        mockAccount.accountId,
        mockBinanceCoinErc20Token,
        tokenBalancesRegistry,
      ),
    ).toBe('0')
  })

  it('returns zero balance if chainId is unknown', () => {
    const tokenBalancesRegistry = createEmptyTokenBalancesRegistry()
    setBalance({
      accountId: mockAccount.accountId,
      chainId: '0xdeadbeef',
      contractAddress: mockBasicAttentionToken.contractAddress.toLowerCase(),
      balance: '123',
      tokenBalancesRegistry,
      coinType: mockBasicAttentionToken.coin,
      tokenId: '',
      zcashTokenType: BraveWallet.ZCashTokenType.kNone,
    })

    expect(
      getBalance(
        mockAccount.accountId,
        mockBinanceCoinErc20Token,
        tokenBalancesRegistry,
      ),
    ).toBe('0')
  })

  it('returns zero balance if token contract is unknown', () => {
    const tokenBalancesRegistry = createEmptyTokenBalancesRegistry()
    setBalance({
      accountId: mockAccount.accountId,
      chainId: mockBasicAttentionToken.chainId,
      contractAddress: '0xdeadbeef',
      balance: '123',
      tokenBalancesRegistry,
      coinType: mockBasicAttentionToken.coin,
      tokenId: '',
      zcashTokenType: BraveWallet.ZCashTokenType.kNone,
    })

    expect(
      getBalance(
        mockAccount.accountId,
        mockBinanceCoinErc20Token,
        tokenBalancesRegistry,
      ),
    ).toBe('0')
  })

  it('returns empty string if tokenBalancesRegistry is undefined', () => {
    expect(
      getBalance(mockAccount.accountId, mockBinanceCoinErc20Token, undefined),
    ).toBe('')
  })
})

describe('parseTokenBalance', () => {
  it.each([
    ['1.5', '1500000'],
    [' 7 ', '7000000'],
    ['.5', '500000'],
    ['0.000001', '1'],
    ['0.0000001', undefined],
    ['0', undefined],
    ['-1', undefined],
    ['0x10', undefined],
    ['1e3', undefined],
    ['.', undefined],
    ['', undefined],
  ])('parses "%s"', (text, balance) => {
    expect(parseTokenBalance(text, 6)).toBe(balance)
  })
})

describe('sortTokensByBalance', () => {
  const makePrice = (
    { coin, chainId, contractAddress }: BraveWallet.BlockchainToken,
    price: string,
  ): BraveWallet.AssetPrice => ({
    coin,
    chainId,
    address: contractAddress,
    price,
    percentageChange24h: '0',
    vsCurrency: 'usd',
    cacheStatus: BraveWallet.Gate3CacheStatus.kHit,
    source: BraveWallet.AssetPriceSource.kCoingecko,
  })

  it('puts owned tokens first, the most valuable on top', () => {
    const sortedTokens = [
      mockUSDCoin, // $20
      mockBasicAttentionToken, // $10
      mockAlgorandErc20Token, // 7, no price
      mockZrxErc20Token, // 5, no price
      mockEthToken, // native, not owned
      mockBinanceCoinErc20Token, // not owned
    ]
    const balances = {
      [getAssetIdKey(mockUSDCoin)]: '20000000',
      [getAssetIdKey(mockBasicAttentionToken)]: '100000000000000000000',
      [getAssetIdKey(mockAlgorandErc20Token)]: '7',
      [getAssetIdKey(mockZrxErc20Token)]: '5000',
      [getAssetIdKey(mockEthToken)]: '0',
    }
    const tokens = sortedTokens.map((token) => ({
      ...token,
      ...(token === mockAlgorandErc20Token && { decimals: 0 }),
      ...(token === mockZrxErc20Token && { decimals: 3 }),
    }))
    expect(
      sortTokensByBalance(tokens.toReversed(), balances, [
        makePrice(mockUSDCoin, '1'),
        makePrice(mockBasicAttentionToken, '0.1'),
        makePrice(mockEthToken, '4000'),
      ]),
    ).toEqual(tokens)
  })
})

describe('getPercentAmount', () => {
  it.each([
    ['25% of 1 ETH', '1000000000000000000', 0.25, '0.25'],
    ['50% of 1 ETH', '1000000000000000000', 0.5, '0.5'],
    ['75% of 1 ETH', '1000000000000000000', 0.75, '0.75'],
    ['100% of 1 ETH', '1000000000000000000', 1, '1'],
    [
      '100% of 1.000000000000000001 ETH',
      '1000000000000000001',
      1,
      '1.000000000000000001',
    ], // 1.000000000000000001 ---(100%)---> 1.000000000000000001
    ['100% of 50.297939 ETH', '50297939000000000000', 1, '50.297939'], // 50.297939 ---(100%)---> 50.297939
    ['25% of 0.0001 ETH', '100000000000000', 0.25, '0.000025'], // 0.0001 ---(25%)---> 0.000025
  ])(
    'should compute %s correctly',
    (_, balance: string, percent, expected: string) => {
      const tokenBalancesRegistry = createEmptyTokenBalancesRegistry()
      setBalance({
        accountId: mockAccount.accountId,
        chainId: mockERC20Token.chainId,
        contractAddress: mockERC20Token.contractAddress,
        balance,
        tokenBalancesRegistry,
        coinType: mockERC20Token.coin,
        tokenId: '',
        zcashTokenType: BraveWallet.ZCashTokenType.kNone,
      })

      expect(
        getPercentAmount(
          mockERC20Token,
          mockAccount.accountId,
          percent,
          tokenBalancesRegistry,
        ),
      ).toBe(expected)
    },
  )
})
