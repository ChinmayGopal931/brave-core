// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { ReceivedPayment } from '$wallet/constants/types'

// utils
import { getLocale } from '$web-common/locale'
import { formatDateAsRelative } from '$wallet/utils/datetime-utils'

// hooks
import { useReceivedPaymentInfo } from '$wallet/common/hooks/use_received_payments'

// components
import {
  withPlaceholderIcon, //
} from '$wallet/components/shared/create-placeholder-icon'

// style
import {
  AssetIcon,
  AssetValueText,
  BalancesColumn,
  DateText,
  FiatValueText,
  IconWrapper,
  IntentAddressText,
  PortfolioTransactionItemWrapper,
  TokenNameText,
  TokenSymbolText,
  TransactionTypeIcon,
  TransactionTypeText,
} from '../portfolio_transaction_item/portfolio_transaction_item.style'
import { Column, Row } from '$wallet/components/shared/style'

const AssetIconWithPlaceholder = withPlaceholderIcon(AssetIcon, {
  size: 'medium',
  marginLeft: 0,
  marginRight: 0,
})

interface Props {
  payment: ReceivedPayment
  onClick?: (payment: ReceivedPayment) => void
}

export const ReceivedPaymentItem = ({ payment, onClick }: Props) => {
  const { account, amount, asset, fiatValue } = useReceivedPaymentInfo(payment)

  return (
    <PortfolioTransactionItemWrapper onClick={() => onClick?.(payment)}>
      <Column fullWidth={true}>
        <Row
          justifyContent='flex-start'
          padding='2px'
          margin='0px 0px 4px 0px'
        >
          <DateText variant='small.regular'>
            {formatDateAsRelative(new Date(payment.createdTime.msec))}
          </DateText>
          <TransactionTypeIcon name='arrow-down' />
          <TransactionTypeText variant='small.regular'>
            {getLocale(S.BRAVE_WALLET_TRANSACTION_RECEIVED)}{' '}
            {getLocale(S.BRAVE_WALLET_SWAP_TO)}
          </TransactionTypeText>
          <IntentAddressText variant='small.semibold'>
            {account?.name}
          </IntentAddressText>
        </Row>
        <Row justifyContent='space-between'>
          <Row
            justifyContent='flex-start'
            padding='5px 0px'
            width='unset'
          >
            <IconWrapper margin='0px 12px 0px 0px'>
              <AssetIconWithPlaceholder asset={asset} />
            </IconWrapper>
            <Column alignItems='flex-start'>
              <TokenNameText
                variant='default.semibold'
                textAlign='left'
              >
                {asset?.name}
              </TokenNameText>
              <TokenSymbolText
                variant='small.regular'
                textAlign='left'
              >
                {asset?.symbol}
              </TokenSymbolText>
            </Column>
          </Row>
          <BalancesColumn alignItems='flex-end'>
            <AssetValueText
              variant='default.semibold'
              textAlign='right'
            >
              {amount}
            </AssetValueText>
            <FiatValueText
              variant='small.regular'
              textAlign='right'
            >
              {fiatValue}
            </FiatValueText>
          </BalancesColumn>
        </Row>
      </Column>
    </PortfolioTransactionItemWrapper>
  )
}
