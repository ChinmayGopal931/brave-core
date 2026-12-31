// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Button from '@brave/nala/react/button'

// types
import { ReceivedPayment } from '$wallet/constants/types'

// utils
import { getLocale } from '$web-common/locale'

// hooks
import { useLoadReceivedMemosMutation } from '$wallet/common/slices/api.slice'

// style
import { MemoText } from './received_payment_modal.style'
import { Column, Text } from '$wallet/components/shared/style'

interface Props {
  payment: ReceivedPayment
}

export const ReceivedMemos = ({ payment }: Props) => {
  const [loadMemos, { data: memos, isLoading, isError }] =
    useLoadReceivedMemosMutation()

  return (
    <Column
      alignItems='flex-start'
      gap='8px'
      aria-live='polite'
    >
      {memos?.map((memo, index) => (
        <MemoText
          key={index}
          dir='auto'
          variant='default.regular'
          textAlign='left'
        >
          {memo}
        </MemoText>
      ))}
      {memos?.length === 0 && (
        <MemoText
          variant='default.regular'
          textAlign='left'
        >
          {getLocale(S.BRAVE_WALLET_NO_TEXT_MEMO)}
        </MemoText>
      )}
      {!memos && (
        <>
          {isError && (
            <Text
              variant='default.regular'
              textAlign='left'
              textColor='error'
            >
              {getLocale(S.BRAVE_WALLET_MEMO_LOAD_ERROR)}
            </Text>
          )}
          <Button
            onClick={() => loadMemos(payment)}
            kind='outline'
            size='small'
            isLoading={isLoading}
          >
            {getLocale(S.BRAVE_WALLET_SHOW_MEMO)}
          </Button>
          <Text
            variant='small.regular'
            textAlign='left'
            textColor='tertiary'
          >
            {getLocale(S.BRAVE_WALLET_SHOW_MEMO_DESCRIPTION)}
          </Text>
        </>
      )}
    </Column>
  )
}
