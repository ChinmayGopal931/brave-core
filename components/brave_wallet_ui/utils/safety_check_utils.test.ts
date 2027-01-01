// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// mocks
import {
  mockAccount,
  mockBtcAccount,
  mockSolanaAccount,
} from '../common/constants/mocks'

// utils
import {
  getRecipientChecks,
  getSiteChecks,
  isLookalikeAddress,
  isPayment,
} from './safety_check_utils'

const NOW = new Date(2026, 11, 30).getTime()
const DAY = 24 * 60 * 60 * 1000
const FRIEND = '0x1234567890abcdef1234567890abcdef12345678'
const UNKNOWN_ADDRESS = '0x9999999999999999999999999999999999999999'
const DOT_ADDRESS = '15oF4uVJwmo4TdGW7VfQxNLavjCXviqxT9S1MgbjMNHr6Sp5'
const SIMILAR_DOT_ADDRESS = '15oF4aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaar6Sp5'

describe('isLookalikeAddress', () => {
  it('finds an address with the same start and end', () => {
    expect(
      isLookalikeAddress(FRIEND, '0x1234aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa5678'),
    ).toBe(true)
    // The case of the letters is no difference.
    expect(
      isLookalikeAddress(FRIEND, '0x12345AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA78'),
    ).toBe(true)
    expect(isLookalikeAddress(DOT_ADDRESS, SIMILAR_DOT_ADDRESS)).toBe(true)
  })

  it('ignores the same address and addresses that differ enough', () => {
    expect(isLookalikeAddress(FRIEND, FRIEND.toUpperCase())).toBe(false)
    expect(
      isLookalikeAddress(FRIEND, '0x123aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa678'),
    ).toBe(false)
    // One equal side alone is no sign, many people use such addresses.
    expect(
      isLookalikeAddress(FRIEND, '0x123456789aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
    ).toBe(false)
    expect(
      isLookalikeAddress(FRIEND, '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa012345678'),
    ).toBe(false)
  })

  it('ignores the start that all addresses of a kind have', () => {
    for (const prefix of ['addr1q', 'bc1q', 'f410f']) {
      expect(
        isLookalikeAddress(`${prefix}ab4xk7m2dz78`, `${prefix}tn9qe3w5hz78`),
      ).toBe(false)
      expect(
        isLookalikeAddress(`${prefix}ab4xk7m2dz78`, `${prefix}ab4xe3w5dz78`),
      ).toBe(true)
    }
  })
})

describe('isPayment', () => {
  const isPaymentFrom = (
    { accountId }: BraveWallet.AccountInfo,
    txType: BraveWallet.TransactionType,
  ) => isPayment({ fromAccountId: accountId, txType })

  it('finds transactions that pay their recipient', () => {
    for (const txType of [
      BraveWallet.TransactionType.ETHSend,
      BraveWallet.TransactionType.ERC20Transfer,
      BraveWallet.TransactionType.ETHFilForwarderTransfer,
    ]) {
      expect(isPaymentFrom(mockAccount, txType)).toBe(true)
    }
    expect(
      isPaymentFrom(
        mockSolanaAccount,
        BraveWallet.TransactionType.SolanaSystemTransfer,
      ),
    ).toBe(true)
    expect(
      isPaymentFrom(mockBtcAccount, BraveWallet.TransactionType.Other),
    ).toBe(true)
  })

  it('ignores approvals and other calls of contracts', () => {
    for (const txType of [
      BraveWallet.TransactionType.ERC20Approve,
      BraveWallet.TransactionType.ERC721SetApprovalForAll,
      BraveWallet.TransactionType.ETHSwap,
      BraveWallet.TransactionType.Other,
    ]) {
      expect(isPaymentFrom(mockAccount, txType)).toBe(false)
    }
    for (const txType of [
      BraveWallet.TransactionType.SolanaDappSignAndSendTransaction,
      BraveWallet.TransactionType.SolanaRevokeTokenDelegate,
      BraveWallet.TransactionType.SolanaStake,
    ]) {
      expect(isPaymentFrom(mockSolanaAccount, txType)).toBe(false)
    }
  })
})

describe('getSiteChecks', () => {
  const getChecks = (
    siteInfo: Partial<BraveWallet.WalletSiteInfo>,
    { isPrivateWindow = false, isLockdownModeOn = false } = {},
  ) =>
    getSiteChecks(
      {
        isPopular: false,
        similarHost: undefined,
        visitCount: 1,
        firstVisitTime: { msec: NOW },
        ...siteInfo,
      },
      { isPrivateWindow, isLockdownModeOn, now: NOW },
    )
  const getLevels = (...args: Parameters<typeof getChecks>) =>
    getChecks(...args).map(({ level }) => level)

  it('warns about a new website', () => {
    expect(getChecks({})).toEqual([
      {
        level: 'warning',
        title: { key: S.BRAVE_WALLET_SAFETY_NEW_SITE_TITLE },
        description: { key: S.BRAVE_WALLET_SAFETY_NEW_SITE_DESCRIPTION },
      },
    ])
    expect(getLevels({ isPopular: true })).toEqual(['ok', 'info'])
  })

  it('warns about a website if the history has nothing about it', () => {
    expect(getChecks({ visitCount: 0, firstVisitTime: undefined })).toEqual([
      {
        level: 'warning',
        title: { key: S.BRAVE_WALLET_SAFETY_NEW_SITE_TITLE },
        description: { key: S.BRAVE_WALLET_SAFETY_NEW_SITE_DESCRIPTION },
      },
    ])
  })

  it('warns about a website that was only opened once, days ago', () => {
    expect(getLevels({ firstVisitTime: { msec: NOW - 3 * DAY } })).toEqual([
      'warning',
    ])
  })

  it('does not call earlier visits of the same day new', () => {
    expect(
      getChecks({ visitCount: 5, firstVisitTime: { msec: NOW - DAY / 2 } }),
    ).toEqual([
      {
        level: 'warning',
        title: { key: S.BRAVE_WALLET_SAFETY_NEW_SITE_TITLE },
        description: { key: S.BRAVE_WALLET_SAFETY_RECENT_SITE_DESCRIPTION },
      },
    ])
  })

  it('knows websites from the history', () => {
    expect(
      getChecks({ visitCount: 5, firstVisitTime: { msec: NOW - 3 * DAY } }),
    ).toEqual([
      {
        level: 'ok',
        title: { key: S.BRAVE_WALLET_SAFETY_VISITED_SITE_TITLE },
        description: {
          key: S.BRAVE_WALLET_SAFETY_VISITED_SITE_DESCRIPTION,
          values: ['5', expect.stringContaining('2026')],
        },
      },
    ])
  })

  it('warns about a name that is nearly the same', () => {
    expect(getChecks({ similarHost: 'app.uniswap.org' })).toEqual([
      {
        level: 'danger',
        title: {
          key: S.BRAVE_WALLET_SAFETY_SIMILAR_SITE_TITLE,
          values: ['app.uniswap.org'],
        },
        description: { key: S.BRAVE_WALLET_SAFETY_SIMILAR_SITE_DESCRIPTION },
      },
    ])
    // The user knows this one.
    expect(
      getLevels({
        similarHost: 'app.uniswap.org',
        visitCount: 5,
        firstVisitTime: { msec: NOW - 3 * DAY },
      }),
    ).toEqual(['ok'])
  })

  it('says nothing about the history in a private window', () => {
    const options = { isPrivateWindow: true }
    expect(
      getLevels({ visitCount: 0, firstVisitTime: undefined }, options),
    ).toEqual([])
    expect(getLevels({ similarHost: 'app.uniswap.org' }, options)).toEqual([
      'danger',
    ])
  })

  it('tells in lockdown mode that websites see the IP address', () => {
    const options = { isPrivateWindow: true, isLockdownModeOn: true }
    expect(getChecks({}, options)).toEqual([
      {
        level: 'warning',
        title: { key: S.BRAVE_WALLET_SAFETY_SITE_SEES_IP_ADDRESS_TITLE },
      },
    ])
  })
})

describe('getRecipientChecks', () => {
  const getChecks = (
    recipient: string,
    args?: Partial<Parameters<typeof getRecipientChecks>[0]>,
  ) =>
    getRecipientChecks({
      recipient,
      coin: BraveWallet.CoinType.ETH,
      ownAccountName: undefined,
      pastPayments: [
        { address: FRIEND, time: NOW - DAY },
        { address: FRIEND, time: NOW - 9 * DAY },
      ],
      ...args,
    })
  const newAddressChecks = [
    {
      level: 'warning',
      title: { key: S.BRAVE_WALLET_SAFETY_NEW_ADDRESS_TITLE },
      description: { key: S.BRAVE_WALLET_SAFETY_NEW_ADDRESS_DESCRIPTION },
    },
  ]

  it('knows own accounts', () => {
    expect(getChecks(UNKNOWN_ADDRESS, { ownAccountName: 'Account 2' })).toEqual(
      [
        {
          level: 'ok',
          title: {
            key: S.BRAVE_WALLET_SAFETY_OWN_ACCOUNT_TITLE,
            values: ['Account 2'],
          },
        },
      ],
    )
  })

  it('counts earlier payments', () => {
    const paidAddressChecks = [
      {
        level: 'ok',
        title: { key: S.BRAVE_WALLET_SAFETY_PAID_ADDRESS_TITLE },
        description: {
          key: S.BRAVE_WALLET_SAFETY_PAID_ADDRESS_DESCRIPTION,
          values: [
            '2',
            new Date(NOW - DAY).toLocaleDateString(undefined, {
              dateStyle: 'medium',
            }),
          ],
        },
      },
    ]
    expect(getChecks(FRIEND)).toEqual(paidAddressChecks)
    expect(getChecks(FRIEND.toUpperCase())).toEqual(paidAddressChecks)
  })

  it('warns about new and similar addresses', () => {
    expect(getChecks(UNKNOWN_ADDRESS)).toEqual(newAddressChecks)
    expect(
      getChecks('0x1234aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa5678'),
    ).toMatchObject([
      {
        level: 'danger',
        title: { key: S.BRAVE_WALLET_SAFETY_SIMILAR_ADDRESS_TITLE },
        description: {
          key: S.BRAVE_WALLET_SAFETY_SIMILAR_ADDRESS_DESCRIPTION,
        },
      },
    ])
  })

  it('preserves the case of Solana addresses when checking past payments', () => {
    const address = mockSolanaAccount.address
    const args = {
      coin: BraveWallet.CoinType.SOL,
      pastPayments: [{ address, time: NOW - DAY }],
    }
    expect(getChecks(address, args)[0].level).toBe('ok')
    // Both base58 strings decode to 32 bytes and refer to different accounts.
    const other = address.replace('DrG', 'Drg')
    expect(getChecks(other, args)[0].level).toBe('danger')
    expect(getChecks(address.replace('DrG', 'Dra'), args)[0].level).toBe(
      'danger',
    )
  })

  it('checks addresses on Polkadot', () => {
    const args = {
      coin: BraveWallet.CoinType.DOT,
      pastPayments: [{ address: DOT_ADDRESS, time: NOW - DAY }],
    }
    expect(getChecks(DOT_ADDRESS, args)[0].level).toBe('ok')
    expect(getChecks(SIMILAR_DOT_ADDRESS, args)[0].level).toBe('danger')
    expect(
      getChecks('14E5nqKAp3oAJcmzgZhUD2RcptBeUBScxKHgJKU4HPNcKVf3', args),
    ).toEqual(newAddressChecks)
  })

  it('expects new addresses on Bitcoin, Cardano, and Zcash', () => {
    for (const coin of [
      BraveWallet.CoinType.BTC,
      BraveWallet.CoinType.ADA,
      BraveWallet.CoinType.ZEC,
    ]) {
      expect(getChecks('u1abc', { coin })).toEqual([])
    }
  })

  it('says nothing without a recipient', () => {
    expect(
      getChecks('', { pastPayments: [{ address: '', time: NOW - DAY }] }),
    ).toEqual([])
  })
})
