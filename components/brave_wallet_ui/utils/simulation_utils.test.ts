// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// utils
import { getTokensWithValue, getValueChange } from './simulation_utils'

// mocks
import { mockUSDCoin } from '../stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '../stories/mock-data/mock-networks'

const { EvmSimulationAssetKind } = BraveWallet

const usdc = { ...mockUSDCoin, chainId: mockEthMainnet.chainId }

const eth = (
  amount: string,
  isIncoming = false,
): BraveWallet.EvmSimulationBalanceChange => ({
  kind: EvmSimulationAssetKind.kNative,
  contractAddress: '',
  tokenId: '',
  amount,
  isIncoming,
})
const erc20 = (
  amount: string,
  isIncoming = true,
  contractAddress = usdc.contractAddress,
) => ({
  ...eth(amount, isIncoming),
  kind: EvmSimulationAssetKind.kErc20,
  contractAddress,
})

const price = (address: string, value: string): BraveWallet.AssetPrice => ({
  coin: BraveWallet.CoinType.ETH,
  chainId: mockEthMainnet.chainId,
  address,
  price: value,
  percentageChange24h: '',
  vsCurrency: 'USD',
  cacheStatus: BraveWallet.Gate3CacheStatus.kHit,
  source: BraveWallet.AssetPriceSource.kCoingecko,
})
const prices = [price('', '2000'), price(usdc.contractAddress, '1')]

const getChange = (
  changes: BraveWallet.EvmSimulationBalanceChange[],
  spotPrices = prices,
) =>
  getValueChange(
    changes,
    getTokensWithValue(changes, mockEthMainnet, [usdc]),
    spotPrices,
  )

const ONE_ETH = '1000000000000000000'

describe('getValueChange', () => {
  it.each([
    ['a fair trade', [eth(ONE_ETH), erc20('1990000000')], -10, 0.5],
    ['a bad trade', [eth(ONE_ETH), erc20('1500000000')], -500, 25],
    ['a gain', [eth(ONE_ETH), erc20('2100000000')], 100, 0],
    ['a payment', [eth(ONE_ETH)], -2000, 0],
    ['two payments', [eth(ONE_ETH), erc20('5000000', false)], -2005, 0],
  ])('compares the values of %s', (_name, changes, total, loss) => {
    const value = getChange(changes)
    expect(value?.total.toNumber()).toBe(total)
    expect(value?.lossPercentage).toBe(loss)
  })

  it('has no total if it does not know the value of everything', () => {
    // A token with a fake name
    expect(
      getChange([
        eth(ONE_ETH),
        erc20('1', true, '0x3333333333333333333333333333333333333333'),
      ]),
    ).toBeUndefined()
    expect(
      getChange([
        eth(ONE_ETH),
        { ...erc20('1'), kind: EvmSimulationAssetKind.kErc721 },
      ]),
    ).toBeUndefined()
    expect(getChange([eth(ONE_ETH), erc20('1')], [prices[0]])).toBeUndefined()
    expect(getChange([])).toBeUndefined()
  })
})
