// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// options
import { getEarnOption } from '../options/earn_options'

// utils
import { loadTimeData } from '$web-common/loadTimeData'
import {
  describeEarnAction,
  findEarnOption,
  formatYearlyGain,
} from './earn_utils'

const OTHER_ADDRESS = '0x2222222222222222222222222222222222222222'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

describe('earn_utils', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('findEarnOption', () => {
    const find = (
      contractAddress: string,
      chainId: string = BraveWallet.MAINNET_CHAIN_ID,
      coin = BraveWallet.CoinType.ETH,
    ) => findEarnOption({ chainId, coin, contractAddress })?.id

    it('finds coins that can earn and what already earns', () => {
      expect(find('')).toBe('eth')
      expect(
        find('', BraveWallet.SOLANA_MAINNET, BraveWallet.CoinType.SOL),
      ).toBe('sol')
      expect(find(getEarnOption('usdc').assetAddress.toLowerCase())).toBe(
        'usdc',
      )
      expect(find(getEarnOption('usdc').receipt!.address)).toBe('usdc')
      expect(find(getEarnOption('dai').assetAddress)).toBe('dai')
      expect(find(getEarnOption('usds').receipt!.address)).toBe('usds')
    })

    it('ignores other coins and networks', () => {
      expect(find(OTHER_ADDRESS)).toBeUndefined()
      expect(find('', '0x2105')).toBeUndefined()
      expect(
        find('', BraveWallet.SOLANA_TESTNET, BraveWallet.CoinType.SOL),
      ).toBeUndefined()
      // A network with the coin type of Ethereum can have the same number.
      expect(find('', BraveWallet.SOLANA_MAINNET)).toBeUndefined()
    })

    it('finds nothing if the feature is off', () => {
      jest.spyOn(loadTimeData, 'getBoolean').mockReturnValue(false)
      expect(find('')).toBeUndefined()
    })
  })

  describe('formatYearlyGain', () => {
    it.each([
      ['usdc', '100000000', '3.5 USDC'],
      ['dai', '100000000000000000000', '3.5 USDS'],
    ] as const)('tells what %s brings', (id, amount, gain) => {
      expect(formatYearlyGain(amount, getEarnOption(id), 0.035)).toBe(
        `${S.BRAVE_WALLET_EARN_AMOUNT_PER_YEAR} ${gain}`,
      )
    })
  })

  describe('describeEarnAction', () => {
    it.each([
      [
        'eth',
        'deposit',
        '1500000000000000000',
        `${S.BRAVE_WALLET_EARN_STAKE_AMOUNT_WITH} 1.5 ETH Lido`,
      ],
      [
        'sol',
        'deposit',
        '2000000000',
        `${S.BRAVE_WALLET_EARN_STAKE_AMOUNT} 2 SOL`,
      ],
      ['sol', 'stop', undefined, `${S.BRAVE_WALLET_EARN_STOP_STAKING} SOL`],
      [
        'sol',
        'withdraw',
        '2000000000',
        `${S.BRAVE_WALLET_EARN_TAKE_AMOUNT_OUT_OF} 2 SOL `
          + S.BRAVE_WALLET_EARN_SOLANA_STAKING,
      ],
      [
        'usdc',
        'deposit',
        '5000000',
        `${S.BRAVE_WALLET_EARN_PUT_AMOUNT_INTO} 5 USDC Aave`,
      ],
      [
        'dai',
        'deposit',
        '5000000000000000000',
        `${S.BRAVE_WALLET_EARN_PUT_AMOUNT_INTO} 5 DAI `
          + `${S.BRAVE_WALLET_EARN_PLACE_THROUGH} Sky Spark`,
      ],
      [
        'usdc',
        'withdraw',
        '2500000',
        `${S.BRAVE_WALLET_EARN_TAKE_AMOUNT_OUT_OF} 2.5 USDC Aave`,
      ],
      [
        'usds',
        'withdraw',
        undefined,
        `${S.BRAVE_WALLET_EARN_TAKE_ALL_OUT_OF} USDS Sky`,
      ],
    ] as const)('describes %s %s %s', (id, type, amount, text) => {
      expect(
        describeEarnAction({ option: getEarnOption(id), type, amount }),
      ).toBe(text)
    })
  })
})
