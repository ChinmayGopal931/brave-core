// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Button from '@brave/nala/react/button'
import Icon from '@brave/nala/react/icon'

// types
import { ReceivedPayment } from '$wallet/constants/types'

// utils
import { getLocale } from '$web-common/locale'
import { copyToClipboard } from '$wallet/utils/copy-to-clipboard'

// hooks
import { useExplorer } from '$wallet/common/hooks/explorer'
import { useOnClickOutside } from '$wallet/common/hooks/useOnClickOutside'
import { useReceivedPaymentInfo } from '$wallet/common/hooks/use_received_payments'

// components
import { PopupModal } from '$wallet/components/desktop/popup-modals/index'
import {
  withPlaceholderIcon, //
} from '$wallet/components/shared/create-placeholder-icon'
import { ReceivedMemos } from './received_memos'

// style
import {
  AssetIcon,
  ContentWrapper,
  DateText,
  HeroBackground,
  HeroContainer,
  HeroContent,
  IconAndValue,
  NetworkNameText,
  SectionInfoText,
  SectionLabel,
  SectionRow,
  StatusBoxWrapper,
  TransactionFiatText,
  TransactionTotalText,
  TransactionTypeText,
  TransactionValues,
} from '../transaction_details_modal/transaction_details_modal.style'
import { Row, VerticalDivider } from '$wallet/components/shared/style'

const AssetIconWithPlaceholder = withPlaceholderIcon(AssetIcon, {
  size: 'big',
  marginLeft: 0,
  marginRight: 0,
})

interface Props {
  payment: ReceivedPayment
  onClose: () => void
}

export const ReceivedPaymentModal = ({ payment, onClose }: Props) => {
  // refs
  const modalRef = React.useRef<HTMLDivElement>(null)

  // hooks
  const { account, amount, asset, fiatValue, network } =
    useReceivedPaymentInfo(payment)
  const viewOnBlockExplorer = useExplorer(network)
  useOnClickOutside(modalRef, onClose, true)

  // render
  return (
    <PopupModal
      onClose={onClose}
      title={getLocale(S.BRAVE_WALLET_DETAILS)}
      width='630px'
      ref={modalRef}
    >
      <ContentWrapper
        fullWidth={true}
        fullHeight={true}
        justifyContent='flex-start'
      >
        <HeroContainer width='100%'>
          <HeroBackground />
          <HeroContent
            width='100%'
            justifyContent='space-between'
          >
            <IconAndValue width='unset'>
              <Row
                width='unset'
                padding='0px 24px'
              >
                <AssetIconWithPlaceholder asset={asset} />
              </Row>
              <TransactionValues>
                <TransactionTypeText
                  variant='large.regular'
                  textAlign='left'
                >
                  {getLocale(S.BRAVE_WALLET_TRANSACTION_RECEIVED)}
                </TransactionTypeText>
                <TransactionTotalText
                  variant='large.semibold'
                  textAlign='left'
                >
                  {amount}
                </TransactionTotalText>
                <TransactionFiatText
                  variant='small.regular'
                  textAlign='left'
                >
                  {fiatValue}
                </TransactionFiatText>
              </TransactionValues>
            </IconAndValue>
            <StatusBoxWrapper>
              <DateText
                variant='small.regular'
                textAlign='right'
              >
                {new Date(payment.createdTime.msec).toUTCString()}
              </DateText>
              <NetworkNameText
                variant='small.regular'
                textAlign='right'
              >
                {network?.chainName}
              </NetworkNameText>
            </StatusBoxWrapper>
          </HeroContent>
        </HeroContainer>

        <SectionRow
          alignItems='flex-start'
          padding='16px 0px'
        >
          <SectionLabel
            variant='default.regular'
            textAlign='left'
          >
            {getLocale(S.BRAVE_WALLET_MEMO)}
          </SectionLabel>
          <ReceivedMemos payment={payment} />
        </SectionRow>
        <VerticalDivider />

        <SectionRow padding='16px 0px'>
          <SectionLabel
            variant='default.regular'
            textAlign='left'
          >
            {getLocale(S.BRAVE_WALLET_TRANSACTION_DETAIL_HASH)}
          </SectionLabel>
          <Row
            justifyContent='space-between'
            gap='12px'
          >
            <SectionInfoText
              variant='default.regular'
              textAlign='left'
            >
              {payment.txHash}
            </SectionInfoText>
            <Row
              width='unset'
              gap='12px'
            >
              <Button
                onClick={() => copyToClipboard(payment.txHash)}
                kind='outline'
                size='tiny'
                fab
              >
                <Icon
                  name='copy'
                  title={getLocale(S.BRAVE_WALLET_TRANSACTION_COPY_HASH)}
                />
              </Button>
              <Button
                onClick={viewOnBlockExplorer('tx', payment.txHash)}
                kind='outline'
                size='tiny'
                fab
              >
                <Icon
                  name='launch'
                  title={getLocale(S.BRAVE_WALLET_TRANSACTION_EXPLORER)}
                />
              </Button>
            </Row>
          </Row>
        </SectionRow>
        <VerticalDivider />

        <SectionRow padding='16px 0px 0px 0px'>
          <SectionLabel
            variant='default.regular'
            textAlign='left'
          >
            {getLocale(S.BRAVE_WALLET_SWAP_TO)}
          </SectionLabel>
          <SectionInfoText
            variant='default.regular'
            textAlign='left'
          >
            {account?.name}
          </SectionInfoText>
        </SectionRow>
      </ContentWrapper>
    </PopupModal>
  )
}
