// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// constants
import { MAINNET_USDC_CONTRACT_ADDRESS } from '../common/constants/magics'

// utils
import { loadTimeData } from '$web-common/loadTimeData'
import { hexStrToNumberArray } from './hex-utils'
import {
  getMaxShieldedPayment,
  getShieldDeposit,
  getShieldedPaymentWarning,
  getRecoverableNotes,
  getShieldExit,
  PRIVACY_POOLS,
  splitShieldAmount,
} from './shield_utils'

// mocks
import { mockSolanaTransactionInfo } from '../stories/mock-data/mock-transaction-info'

const { MAINNET_CHAIN_ID, SEPOLIA_CHAIN_ID } = BraveWallet
const mainnet = PRIVACY_POOLS[MAINNET_CHAIN_ID]!
const sepolia = PRIVACY_POOLS[SEPOLIA_CHAIN_ID]!
const privacyPools = '0x6818809EefCe719E480a7526D76bD3e561526b46'

const makeTransaction = (
  to: string,
  data: string,
  chainId = MAINNET_CHAIN_ID,
) =>
  ({
    chainId,
    txDataUnion: {
      ethTxData1559: { baseData: { to, data: hexStrToNumberArray(data) } },
    },
  }) as Parameters<typeof getShieldDeposit>[0]

const makeDepositData = (tokenAddress: string) =>
  '0x0efe6a8b'
  + tokenAddress.slice(2).padStart(64, '0')
  + (100_000_000).toString(16).padStart(64, '0')
  + '1'.repeat(64)

const usdcDeposit = makeDepositData(MAINNET_USDC_CONTRACT_ADDRESS)

/** Takes back 99.5 USDC. */
const usdcExit =
  '0x71235b34'
  + '1'.repeat(64).repeat(10)
  + (99_500_000).toString(16).padStart(64, '0')
  + '1'.repeat(64)

const balance = {
  notes: [
    { value: '49750000', isApproved: true, deposit: 0, depositor: '' },
    { value: '99500000', isApproved: true, deposit: 1, depositor: '' },
    { value: '149250000', isApproved: false, deposit: 2, depositor: '' },
    // Spent, or taken back.
    { value: '0', isApproved: false, deposit: 3, depositor: '' },
  ],
}

describe('shield utils', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('reads the amount of a deposit', () => {
    expect(getShieldDeposit(makeTransaction(privacyPools, usdcDeposit))).toBe(
      '100000000',
    )
  })

  it.each([
    ['another contract', MAINNET_USDC_CONTRACT_ADDRESS, usdcDeposit],
    [
      'another method',
      privacyPools,
      usdcDeposit.replace('0efe6a8b', '095ea7b3'),
    ],
    [
      'another token',
      privacyPools,
      makeDepositData('0x1111111111111111111111111111111111111111'),
    ],
    ['no parameters', privacyPools, '0x0efe6a8b'],
  ])('ignores a call with %s', (_, to, data) => {
    expect(getShieldDeposit(makeTransaction(to, data))).toBeUndefined()
  })

  it('finds no deposit in a transaction of another coin', () => {
    expect(
      getShieldDeposit({
        ...mockSolanaTransactionInfo,
        dappOriginInfo: undefined,
      }),
    ).toBeUndefined()
  })

  it('finds no deposit if the feature is off', () => {
    jest.spyOn(loadTimeData, 'getBoolean').mockReturnValue(false)
    expect(
      getShieldDeposit(makeTransaction(privacyPools, usdcDeposit)),
    ).toBeUndefined()
  })

  it("doesn't trust a deposit that a site has made", () => {
    expect(
      getShieldDeposit({
        ...makeTransaction(privacyPools, usdcDeposit),
        dappOriginInfo: {
          originSpec: 'https://example.com',
          eTldPlusOne: 'example.com',
        },
      }),
    ).toBeUndefined()
  })

  it('splits an amount into fee and rest', () => {
    expect(splitShieldAmount('100000000', 50)).toEqual({
      fee: '500000',
      rest: '99500000',
    })
    expect(splitShieldAmount('25000001', 50)).toEqual({
      fee: '125000',
      rest: '24875001',
    })
  })

  it('recognizes a deposit that is taken back', () => {
    expect(getShieldExit(makeTransaction(mainnet.usdcPool, usdcExit))).toBe(
      '99500000',
    )
    expect(
      getShieldExit(makeTransaction(privacyPools, usdcExit)),
    ).toBeUndefined()
    expect(
      getShieldExit(makeTransaction(mainnet.usdcPool, usdcDeposit)),
    ).toBeUndefined()
    expect(getShieldExit(mockSolanaTransactionInfo)).toBeUndefined()
  })

  it('only knows the contracts of the network', () => {
    const testDeposit = makeDepositData(sepolia.usdc)
    const isKnown = (to: string, data: string, chainId: string) => {
      const transaction = makeTransaction(to, data, chainId)
      return !!(getShieldDeposit(transaction) || getShieldExit(transaction))
    }
    expect(isKnown(sepolia.entrypoint, testDeposit, SEPOLIA_CHAIN_ID)).toBe(
      true,
    )
    expect(isKnown(sepolia.usdcPool, usdcExit, SEPOLIA_CHAIN_ID)).toBe(true)
    expect(isKnown(mainnet.entrypoint, usdcDeposit, SEPOLIA_CHAIN_ID)).toBe(
      false,
    )
    expect(isKnown(mainnet.usdcPool, usdcExit, SEPOLIA_CHAIN_ID)).toBe(false)
    expect(
      isKnown(mainnet.usdcPool, usdcExit, BraveWallet.BASE_MAINNET_CHAIN_ID),
    ).toBe(false)
  })

  it('finds the deposits that can be taken back', () => {
    expect(getRecoverableNotes(balance)).toEqual([balance.notes[2]])
  })

  it('finds the largest payment', () => {
    const notes = [...balance.notes].reverse()
    expect(getMaxShieldedPayment(balance)).toBe('99500000')
    expect(getMaxShieldedPayment({ notes })).toBe('99500000')
    expect(getMaxShieldedPayment({ notes: [] })).toBe('0')
  })

  it('warns when others can guess who pays', () => {
    const own = '0xAbCdef0000000000000000000000000000000001'
    const other = '0xabcdef0000000000000000000000000000000002'
    expect(
      getShieldedPaymentWarning(balance, [own], own.toLowerCase(), '1'),
    ).toBe(S.BRAVE_WALLET_PRIVATE_BALANCE_OWN_ACCOUNT_WARNING)
    expect(getShieldedPaymentWarning(balance, [own], other, '49750000')).toBe(
      S.BRAVE_WALLET_PRIVATE_BALANCE_SAME_AMOUNT_WARNING,
    )
    expect(
      getShieldedPaymentWarning(balance, [own], other, '40000000'),
    ).toBeUndefined()
  })
})
