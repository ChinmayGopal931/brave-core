// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet, SerializableTransactionInfo } from '../constants/types'

// utils
import { addressesMatch } from './account-utils'
import { reduceAddress } from './reduce-address'
import {
  getSetApprovalForAllOperator,
  getTransactionApprovalTargetAddress,
  getTransactionInteractionAddress,
  getTransactionToAddress,
} from './tx-utils'

const MS_PER_DAY = 24 * 60 * 60 * 1000

// Two addresses are only this similar if someone wanted it.
const MIN_EQUAL_CHARACTERS = 7
const MIN_EQUAL_CHARACTERS_PER_SIDE = 2

// All addresses of a kind start with these characters.
const ADDRESS_PREFIX = /^(0x|addr1.|bc1.|f410f)/

const PAYMENT_TYPES = [
  BraveWallet.TransactionType.ETHSend,
  BraveWallet.TransactionType.ERC20Transfer,
  BraveWallet.TransactionType.ERC721TransferFrom,
  BraveWallet.TransactionType.ERC721SafeTransferFrom,
  BraveWallet.TransactionType.ERC1155SafeTransferFrom,
  BraveWallet.TransactionType.ETHFilForwarderTransfer,
  BraveWallet.TransactionType.SolanaSystemTransfer,
  BraveWallet.TransactionType.SolanaSPLTokenTransfer,
  BraveWallet.TransactionType
    .SolanaSPLTokenTransferWithAssociatedTokenAccountCreation,
  BraveWallet.TransactionType.SolanaCompressedNftTransfer,
]

/** The key of a text, and the values for its placeholders. */
export interface SafetyCheckText {
  key: string
  values?: string[]
}

/** Something that is good to know before trusting a website or an address. */
export interface SafetyCheck {
  level: 'ok' | 'info' | 'warning' | 'danger'
  title: SafetyCheckText
  description?: SafetyCheckText
}

/** A payment that was sent before. */
interface PastPayment {
  address: string
  time: number
}

const formatDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' })

const countEqualCharacters = (first: string, second: string) => {
  let count = 0
  while (count < first.length && first[count] === second[count]) {
    count++
  }
  return count
}

const reverse = (text: string) => [...text].reverse().join('')

/** Tells if someone could mistake an address for another one. */
export const isLookalikeAddress = (
  address: string,
  otherAddress: string,
  coin = BraveWallet.CoinType.ETH,
) => {
  if (addressesMatch(address, otherAddress, coin)) {
    return false
  }
  // Case can make addresses different without making them easy to tell apart.
  const first = address.toLowerCase().replace(ADDRESS_PREFIX, '')
  const second = otherAddress.toLowerCase().replace(ADDRESS_PREFIX, '')
  const startCount = countEqualCharacters(first, second)
  const endCount = countEqualCharacters(reverse(first), reverse(second))
  return (
    startCount >= MIN_EQUAL_CHARACTERS_PER_SIDE
    && endCount >= MIN_EQUAL_CHARACTERS_PER_SIDE
    && startCount + endCount >= MIN_EQUAL_CHARACTERS
  )
}

/** Tells if a transaction pays its recipient, and doesn't call a contract. */
export const isPayment = ({
  fromAccountId: { coin },
  txType,
}: Pick<SerializableTransactionInfo, 'fromAccountId' | 'txType'>) =>
  // The wallet only sends payments on the other networks.
  (coin !== BraveWallet.CoinType.ETH && coin !== BraveWallet.CoinType.SOL)
  || PAYMENT_TYPES.includes(txType)

/** Tells if a transaction called a contract, or gave it something. */
export const hasUsedContract = (
  tx: SerializableTransactionInfo,
  contract: { address: string; chainId: string },
) =>
  tx.chainId === contract.chainId
  && [
    getTransactionInteractionAddress(tx),
    getTransactionToAddress(tx),
    getTransactionApprovalTargetAddress(tx),
    getSetApprovalForAllOperator(tx),
  ].some((address) => address.toLowerCase() === contract.address.toLowerCase())

export const getSiteChecks = (
  siteInfo: BraveWallet.WalletSiteInfo,
  {
    isPrivateWindow,
    isLockdownModeOn,
    now,
  }: { isPrivateWindow: boolean; isLockdownModeOn: boolean; now: number },
): SafetyCheck[] => {
  const { isPopular, similarHost, visitCount, firstVisitTime } = siteInfo
  const isKnownToUser =
    visitCount > 1 && !!firstVisitTime && now - firstVisitTime.msec > MS_PER_DAY

  if (similarHost && !isKnownToUser) {
    return [
      {
        level: 'danger',
        title: {
          key: S.BRAVE_WALLET_SAFETY_SIMILAR_SITE_TITLE,
          values: [similarHost],
        },
        description: { key: S.BRAVE_WALLET_SAFETY_SIMILAR_SITE_DESCRIPTION },
      },
    ]
  }

  const checks: SafetyCheck[] = []
  if (isPopular) {
    checks.push({
      level: 'ok',
      title: { key: S.BRAVE_WALLET_SAFETY_POPULAR_SITE_TITLE },
    })
  }
  if (isKnownToUser) {
    checks.push({
      level: 'ok',
      title: { key: S.BRAVE_WALLET_SAFETY_VISITED_SITE_TITLE },
      description: {
        key: S.BRAVE_WALLET_SAFETY_VISITED_SITE_DESCRIPTION,
        values: [visitCount.toString(), formatDate(firstVisitTime.msec)],
      },
    })
  } else if (!isPrivateWindow) {
    checks.push({
      level: isPopular ? 'info' : 'warning',
      title: { key: S.BRAVE_WALLET_SAFETY_NEW_SITE_TITLE },
      description: {
        key:
          visitCount > 1
            ? S.BRAVE_WALLET_SAFETY_RECENT_SITE_DESCRIPTION
            : S.BRAVE_WALLET_SAFETY_NEW_SITE_DESCRIPTION,
      },
    })
  }
  if (isLockdownModeOn) {
    checks.push({
      level: 'warning',
      title: { key: S.BRAVE_WALLET_SAFETY_SITE_SEES_IP_ADDRESS_TITLE },
    })
  }
  return checks
}

export const getRecipientChecks = ({
  recipient,
  coin,
  ownAccountName,
  pastPayments,
}: {
  recipient: string
  coin: BraveWallet.CoinType
  ownAccountName: string | undefined
  pastPayments: PastPayment[]
}): SafetyCheck[] => {
  if (!recipient) {
    return []
  }
  if (ownAccountName) {
    return [
      {
        level: 'ok',
        title: {
          key: S.BRAVE_WALLET_SAFETY_OWN_ACCOUNT_TITLE,
          values: [ownAccountName],
        },
      },
    ]
  }

  const paymentsToRecipient = pastPayments.filter(({ address }) =>
    addressesMatch(address, recipient, coin),
  )
  if (paymentsToRecipient.length) {
    const lastTime = Math.max(...paymentsToRecipient.map(({ time }) => time))
    return [
      {
        level: 'ok',
        title: { key: S.BRAVE_WALLET_SAFETY_PAID_ADDRESS_TITLE },
        description: {
          key: S.BRAVE_WALLET_SAFETY_PAID_ADDRESS_DESCRIPTION,
          values: [paymentsToRecipient.length.toString(), formatDate(lastTime)],
        },
      },
    ]
  }

  const similarPayment = pastPayments.find(({ address }) =>
    isLookalikeAddress(address, recipient, coin),
  )
  if (similarPayment) {
    return [
      {
        level: 'danger',
        title: { key: S.BRAVE_WALLET_SAFETY_SIMILAR_ADDRESS_TITLE },
        description: {
          key: S.BRAVE_WALLET_SAFETY_SIMILAR_ADDRESS_DESCRIPTION,
          values: [
            reduceAddress(similarPayment.address),
            formatDate(similarPayment.time),
          ],
        },
      },
    ]
  }

  // Recipients on Bitcoin, Cardano, and Zcash often use a new address for every
  // payment, so a new one means nothing there.
  return [
    BraveWallet.CoinType.ETH,
    BraveWallet.CoinType.SOL,
    BraveWallet.CoinType.FIL,
    BraveWallet.CoinType.DOT,
  ].includes(coin)
    ? [
        {
          level: 'warning',
          title: { key: S.BRAVE_WALLET_SAFETY_NEW_ADDRESS_TITLE },
          description: { key: S.BRAVE_WALLET_SAFETY_NEW_ADDRESS_DESCRIPTION },
        },
      ]
    : []
}
