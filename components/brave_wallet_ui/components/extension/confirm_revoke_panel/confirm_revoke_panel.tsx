// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'
import Icon from '@brave/nala/react/icon'
import Tooltip from '@brave/nala/react/tooltip'

// Types
import { BraveWallet } from '$wallet/constants/types'

// Queries
import {
  useGetAddressByteCodeQuery,
  useGetTokenApprovalsQuery,
} from '$wallet/common/slices/api.slice'

// Hooks
import { useExplorer } from '$wallet/common/hooks/explorer'
import {
  usePendingTransactions, //
} from '$wallet/common/hooks/use-pending-transaction'

// Utils
import { formatLocale, getLocale } from '$web-common/locale'
import { getAddressLabel } from '$wallet/utils/account-utils'
import {
  formatTokenAmount,
  getDelegationContract,
  isUnlimitedAllowance,
} from '$wallet/utils/approval_utils'
import Amount from '$wallet/utils/amount'
import { reduceAddress } from '$wallet/utils/reduce-address'

// Components
import {
  ConfirmationInfoRow, //
} from '../confirmation_info_row/confirmation_info_row'
import { ConfirmationLayout } from '../confirmation_layout/confirmation_layout'
import { LoadingPanel } from '../loading_panel/loading_panel'

// Styled Components
import { ConfirmationButtonLink } from '../shared-panel-styles'

/** Confirms that a contract loses its access to an account or a token. */
export const ConfirmRevokePanel = () => {
  // Hooks
  const {
    currentTokenAllowance,
    erc20ApproveTokenInfo,
    fromAccount,
    selectedPendingTransaction,
    transactionDetails,
    transactionsNetwork,
  } = usePendingTransactions()
  const onClickViewOnBlockExplorer = useExplorer(transactionsNetwork)

  // Computed
  const isDelegation =
    selectedPendingTransaction?.txType
    === BraveWallet.TransactionType.EthRemoveDelegation
  const solanaTxData =
    selectedPendingTransaction?.txType
    === BraveWallet.TransactionType.SolanaRevokeTokenDelegate
      ? selectedPendingTransaction.txDataUnion.solanaTxData
      : undefined

  // Queries
  const { data: byteCode = '' } = useGetAddressByteCodeQuery(
    isDelegation && fromAccount && transactionsNetwork
      ? {
          address: fromAccount.address,
          chainId: transactionsNetwork.chainId,
          coin: BraveWallet.CoinType.ETH,
        }
      : skipToken,
  )
  const { data: tokenApprovals } = useGetTokenApprovalsQuery(
    solanaTxData ? undefined : skipToken,
    { refetchOnMountOrArgChange: true },
  )

  if (!fromAccount || !selectedPendingTransaction || !transactionDetails) {
    return <LoadingPanel />
  }

  // Computed
  const solanaApproval =
    solanaTxData
    && tokenApprovals?.approvals.find(
      ({ accountId, chainId, solanaDelegate }) =>
        chainId === selectedPendingTransaction.chainId
        && accountId.uniqueKey === fromAccount.accountId.uniqueKey
        && solanaDelegate?.tokenAccount === solanaTxData.toWalletAddress
        && solanaDelegate.mint === solanaTxData.tokenAddress,
    )
  const solanaDelegate = solanaApproval?.solanaDelegate
  const token = erc20ApproveTokenInfo ?? transactionDetails.token
  const symbol =
    token?.symbol
    || reduceAddress(solanaTxData?.tokenAddress ?? transactionDetails.recipient)
  const contractAddress = isDelegation
    ? getDelegationContract(byteCode)
    : (solanaApproval?.spenderAddress ?? transactionDetails.approvalTarget)
  // These decimals are the network's if the hook doesn't know the token.
  const allowance =
    solanaApproval?.allowance
    ?? new Amount(currentTokenAllowance ?? '')
      .multiplyByDecimals(transactionDetails.decimals)
      .format()
  const currentAccess = isDelegation
    ? getLocale(S.BRAVE_WALLET_REVOKE_WHOLE_ACCOUNT)
    : isUnlimitedAllowance({ allowance, solanaDelegate })
      ? formatLocale(S.BRAVE_WALLET_APPROVALS_UNLIMITED, { $1: symbol })
      : formatTokenAmount(
          allowance,
          solanaDelegate?.decimals ?? token?.decimals,
          symbol,
        )

  return (
    <ConfirmationLayout
      title={getLocale(S.BRAVE_WALLET_TRANSACTION_TYPE_NAME_REVOKE_ACCESS)}
      heading={
        isDelegation
          ? getLocale(S.BRAVE_WALLET_REVOKE_ACCOUNT_HEADING)
          : formatLocale(S.BRAVE_WALLET_REVOKE_TOKEN_HEADING, { $1: symbol })
      }
      description={
        isDelegation
          ? formatLocale(S.BRAVE_WALLET_REVOKE_ACCOUNT_DESCRIPTION, {
              $1: fromAccount.name,
            })
          : formatLocale(
              solanaTxData
                ? S.BRAVE_WALLET_REVOKE_ADDRESS_DESCRIPTION
                : S.BRAVE_WALLET_REVOKE_CONTRACT_DESCRIPTION,
              { $1: symbol, $2: fromAccount.name },
            )
      }
    >
      {contractAddress && (
        <ConfirmationInfoRow
          label={getLocale(
            solanaTxData ? S.BRAVE_WALLET_ADDRESS : S.BRAVE_WALLET_CONTRACT,
          )}
        >
          <Tooltip text={contractAddress}>
            <ConfirmationButtonLink
              onClick={onClickViewOnBlockExplorer('address', contractAddress)}
            >
              {getAddressLabel(contractAddress)}
              <Icon name='arrow-diagonal-up-right' />
            </ConfirmationButtonLink>
          </Tooltip>
        </ConfirmationInfoRow>
      )}
      <ConfirmationInfoRow
        label={getLocale(S.BRAVE_WALLET_REVOKE_CURRENT_ACCESS)}
        valueColor='error'
      >
        {currentAccess}
      </ConfirmationInfoRow>
      <ConfirmationInfoRow
        label={getLocale(S.BRAVE_WALLET_REVOKE_NEXT_ACCESS)}
        valueColor='success'
      >
        {getLocale(S.BRAVE_WALLET_REVOKE_NOTHING)}
      </ConfirmationInfoRow>
    </ConfirmationLayout>
  )
}
