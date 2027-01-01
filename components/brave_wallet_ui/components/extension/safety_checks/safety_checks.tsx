// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'

// queries
import {
  useGetIsNftApprovalQuery,
  useGetIsPrivateWindowQuery,
  useGetTransactionsQuery,
} from '$wallet/common/slices/api.slice'

// hooks
import { useContractWarning } from '$wallet/common/hooks/use_contract_warning'
import { useWalletSiteInfo } from '$wallet/common/hooks/use_wallet_site_info'
import {
  useWalletTorStatus, //
} from '$wallet/common/hooks/use_wallet_tor_status'

// utils
import { formatLocale } from '$web-common/locale'
import {
  isUnlimitedAllowance,
  TokenApproval,
} from '$wallet/utils/approval_utils'
import {
  getRecipientChecks,
  getSiteChecks,
  hasUsedContract,
  isPayment,
  SafetyCheck,
  SafetyCheckText,
} from '$wallet/utils/safety_check_utils'
import {
  getSetApprovalForAllOperator,
  getTransactionInteractionAddress,
  getTransactionToAddress,
  isSetApprovalForAllTransaction,
} from '$wallet/utils/tx-utils'

// styles
import { Column, Text } from '$wallet/components/shared/style'
import { Item, LevelIcon, List } from './safety_checks.style'

const ICONS: Record<SafetyCheck['level'], string> = {
  ok: 'check-circle-filled',
  info: 'info-filled',
  warning: 'warning-triangle-filled',
  danger: 'warning-circle-filled',
}

const formatText = ({ key, values = [] }: SafetyCheckText) =>
  formatLocale(key, values)

const SafetyChecks = ({ checks }: { checks: SafetyCheck[] }) =>
  checks.length ? (
    <List>
      {checks.map(({ level, title, description }) => (
        <Item
          key={title.key}
          level={level}
        >
          <LevelIcon
            name={ICONS[level]}
            level={level}
          />
          <Column alignItems='flex-start'>
            <Text
              variant='small.semibold'
              textColor='primary'
              textAlign='left'
            >
              {formatText(title)}
            </Text>
            {description && (
              <Text
                variant='small.regular'
                textColor='secondary'
                textAlign='left'
              >
                {formatText(description)}
              </Text>
            )}
          </Column>
        </Item>
      ))}
    </List>
  ) : null

/** Returns undefined until the transactions are loaded. */
const usePastTransactions = (coin: BraveWallet.CoinType) => {
  const { data: transactions } = useGetTransactionsQuery({
    accountId: null,
    chainId: null,
    coinType: coin,
  })
  return transactions?.filter(
    ({ txStatus }) => txStatus === BraveWallet.TransactionStatus.Confirmed,
  )
}

/** Tells if the user knows a website, and if it looks like another one. */
export const SiteSafetyChecks = ({
  originInfo,
}: {
  originInfo: BraveWallet.OriginInfo
}) => {
  const { data: isPrivateWindow, isLoading } = useGetIsPrivateWindowQuery()
  const siteInfo = useWalletSiteInfo(originInfo.originSpec)
  const { torStatus, isLockdownModeOn } = useWalletTorStatus()

  return siteInfo && !isLoading && torStatus !== undefined ? (
    <SafetyChecks
      checks={getSiteChecks(siteInfo, {
        isPrivateWindow: !!isPrivateWindow,
        isLockdownModeOn,
        now: Date.now(),
      })}
    />
  ) : null
}

/** Tells if the user paid an address before, or one that looks like it. */
const RecipientSafetyChecks = (props: {
  recipient: string
  coin: BraveWallet.CoinType
  ownAccountName: string | undefined
}) => {
  const { recipient, coin, ownAccountName } = props
  const transactions = usePastTransactions(coin)

  return transactions ? (
    <SafetyChecks
      checks={getRecipientChecks({
        recipient,
        coin,
        ownAccountName,
        pastPayments: transactions.filter(isPayment).map((tx) => ({
          address: getTransactionToAddress(tx),
          time: tx.createdTime.msec,
        })),
      })}
    />
  ) : null
}

const useContractChecks = (address: string, chainId: string) => {
  // hooks
  const transactions = usePastTransactions(BraveWallet.CoinType.ETH)
  const contractWarning = useContractWarning({
    address,
    chainId,
    coin: BraveWallet.CoinType.ETH,
  })

  // computed
  const isNewToUser =
    !!address
    && transactions
    && !transactions.some((tx) => hasUsedContract(tx, { address, chainId }))
  const checks: SafetyCheck[] = []
  if (contractWarning) {
    checks.push({
      level: contractWarning.isSevere ? 'danger' : 'warning',
      title: { key: contractWarning.title },
      description: { key: contractWarning.description },
    })
  }
  if (isNewToUser) {
    checks.push({
      level: 'warning',
      title: { key: S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE },
      description: { key: S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_DESCRIPTION },
    })
  }
  return checks
}

/** Tells what is unusual about a contract that a transaction calls. */
const ContractSafetyChecks = (props: { contract: string; chainId: string }) => (
  <SafetyChecks checks={useContractChecks(props.contract, props.chainId)} />
)

/** Checks who a transaction pays, or which contract it calls. */
export const TransactionSafetyChecks = (props: {
  transaction: SerializableTransactionInfo
  /** Set if the transaction pays another account of the user. */
  ownAccountName: string | undefined
}) => {
  const { transaction, ownAccountName } = props
  const { coin } = transaction.fromAccountId
  // The recipient is unknown if the wallet can't read the data of the call.
  const address =
    getTransactionToAddress(transaction)
    || getTransactionInteractionAddress(transaction)

  if (isPayment(transaction)) {
    return (
      <RecipientSafetyChecks
        recipient={address}
        coin={coin}
        ownAccountName={ownAccountName}
      />
    )
  }
  return coin === BraveWallet.CoinType.ETH ? (
    <ContractSafetyChecks
      contract={
        isSetApprovalForAllTransaction(transaction)
          ? getSetApprovalForAllOperator(transaction)
          : address
      }
      chainId={transaction.chainId}
    />
  ) : null
}

/** Tells what is unusual about a contract that wants to take tokens. */
export const SpenderSafetyChecks = ({
  spender,
  ...approval
}: Pick<TokenApproval, 'allowance' | 'chainId' | 'tokenAddress'> & {
  spender: string
}) => {
  const checks = useContractChecks(spender, approval.chainId)
  const isUnlimited = isUnlimitedAllowance(approval)
  // The ID of an NFT can be just as large.
  const { currentData: isNft } = useGetIsNftApprovalQuery(
    isUnlimited ? approval : skipToken,
  )
  if (isUnlimited && !isNft) {
    checks.push({
      level: 'warning',
      title: { key: S.BRAVE_WALLET_SAFETY_NO_LIMIT_TITLE },
      description: { key: S.BRAVE_WALLET_SAFETY_NO_LIMIT_DESCRIPTION },
    })
  }

  return <SafetyChecks checks={checks} />
}
