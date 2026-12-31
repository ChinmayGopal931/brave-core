// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Hooks
import {
  TokenSpending,
  useIsApprovalMissing,
} from '$wallet/common/hooks/use_is_approval_missing'
import {
  usePendingTransactions, //
} from '$wallet/common/hooks/use-pending-transaction'

// Utils
import { getLocale } from '$web-common/locale'

// Components
import { BottomSheet } from '$wallet/components/shared/bottom_sheet/bottom_sheet'
import {
  ConfirmRejectButtons, //
} from '../confirm_reject_buttons/confirm_reject_buttons'
import {
  ConfirmationError, //
} from '../confirmation_error/confirmation_error'
import {
  ConfirmationFooterActions, //
} from '../confirmation_footer_actions/confirmation_footer_actions'
import { ConfirmationHeader } from '../confirmation_header/confirmation_header'
import {
  ConfirmationNetworkFee, //
} from '../confirmation_network_fee/confirmation_network_fee'
import { EditNetworkFee } from '../edit_network_fee/edit_network_fee'
import { LoadingPanel } from '../loading_panel/loading_panel'
import { OriginInfoCard } from '../origin_info_card/origin_info_card'
import {
  PendingTransactionDetails, //
} from '../pending_transaction_details/pending_transaction_details'
import {
  TransactionPreview, //
} from '../transaction_preview/transaction_preview'

// Styled Components
import {
  Card,
  ContentWrapper,
  Description,
  InfoBox,
  StyledWrapper,
  Title,
} from '../allow_spend_panel/allow_spend_panel.style'
import { Column, VerticalDivider } from '$wallet/components/shared/style'
import { ScrollableColumn } from '../shared-panel-styles'

interface Props {
  title: string
  heading: string
  description: string
  /** Only possible with an approval for these tokens. */
  spending?: TokenSpending
  onConfirm?: () => Promise<void>
  /** Rows that describe the transaction. */
  children?: React.ReactNode
}

/**
 * Asks to confirm the selected transaction. Shows its network fee, errors and
 * details, so a panel only adds what is special about its kind of transaction.
 */
export const ConfirmationLayout = ({
  title,
  heading,
  description,
  spending,
  onConfirm,
  children,
}: Props) => {
  // State
  const [showEditNetworkFee, setShowEditNetworkFee] = React.useState(false)
  const [showTransactionDetails, setShowTransactionDetails] =
    React.useState(false)

  // Hooks
  const {
    canEditNetworkFee,
    fromAccount,
    gasFee,
    insufficientFundsError,
    insufficientFundsForGasError,
    isConfirmButtonDisabled,
    onConfirm: onConfirmTransaction,
    onReject,
    queueNextTransaction,
    queuePreviousTransaction,
    rejectAllTransactions,
    selectedPendingTransaction,
    transactionDetails,
    transactionsNetwork,
    transactionsQueueLength,
  } = usePendingTransactions()
  const isApprovalMissing = useIsApprovalMissing(
    selectedPendingTransaction,
    spending,
  )

  if (!selectedPendingTransaction || !transactionDetails) {
    return <LoadingPanel />
  }

  return (
    <>
      <StyledWrapper
        width='100%'
        height='100%'
        justifyContent='space-between'
      >
        <ConfirmationHeader
          title={title}
          transactionsQueueLength={transactionsQueueLength}
          queueNextTransaction={queueNextTransaction}
          queuePreviousTransaction={queuePreviousTransaction}
          rejectAllTransactions={rejectAllTransactions}
          close={onReject}
        />
        <VerticalDivider />
        <ContentWrapper
          padding='8px'
          width='100%'
          height='100%'
          justifyContent='flex-start'
          gap='8px'
        >
          <Card
            width='100%'
            height='100%'
            justifyContent='space-between'
          >
            {selectedPendingTransaction.dappOriginInfo && (
              <OriginInfoCard
                origin={selectedPendingTransaction.dappOriginInfo}
              />
            )}
            <ScrollableColumn
              width='100%'
              height='100%'
              justifyContent='flex-start'
            >
              <Column
                width='100%'
                padding='24px 16px 0px 16px'
                gap='8px'
                justifyContent='flex-start'
              >
                <Title>{heading}</Title>
                <Description textColor='tertiary'>{description}</Description>
                {children && (
                  <InfoBox
                    padding='16px'
                    gap='8px'
                    width='100%'
                  >
                    {children}
                  </InfoBox>
                )}
                <TransactionPreview transaction={selectedPendingTransaction} />
                <InfoBox width='100%'>
                  <Column
                    padding='16px'
                    width='100%'
                  >
                    <ConfirmationNetworkFee
                      transactionsNetwork={transactionsNetwork}
                      gasFee={gasFee}
                      transactionDetails={transactionDetails}
                      onClickEditNetworkFee={
                        canEditNetworkFee
                          ? () => setShowEditNetworkFee(true)
                          : undefined
                      }
                    />
                  </Column>
                  <ConfirmationError
                    insufficientFundsError={insufficientFundsError}
                    insufficientFundsForGasError={insufficientFundsForGasError}
                    isApprovalMissing={isApprovalMissing}
                    transactionDetails={transactionDetails}
                    transactionsNetwork={transactionsNetwork}
                    account={fromAccount}
                  />
                </InfoBox>
                <ConfirmationFooterActions
                  onClickDetails={() => setShowTransactionDetails(true)}
                />
              </Column>
            </ScrollableColumn>
            <ConfirmRejectButtons
              onConfirm={onConfirm ?? onConfirmTransaction}
              onReject={onReject}
              isConfirmButtonDisabled={
                isConfirmButtonDisabled || isApprovalMissing
              }
              confirmationId={selectedPendingTransaction.id}
            />
          </Card>
        </ContentWrapper>
      </StyledWrapper>

      <BottomSheet
        isOpen={showTransactionDetails}
        title={getLocale(S.BRAVE_WALLET_DETAILS)}
        onClose={() => setShowTransactionDetails(false)}
      >
        <PendingTransactionDetails
          transactionInfo={selectedPendingTransaction}
          instructions={transactionDetails.instructions}
        />
      </BottomSheet>
      <EditNetworkFee
        isOpen={showEditNetworkFee}
        onCancel={() => setShowEditNetworkFee(false)}
      />
    </>
  )
}
