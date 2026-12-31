// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// utils
import { getLocale } from '$web-common/locale'

// components
import { FieldLabel } from './field_label'

// styles
import { Row } from '$wallet/components/shared/style'
import { InlineButton, Input } from './form.style'

interface Props {
  symbol: string
  value: string
  onChange: (value: string) => void
  isDisabled?: boolean
  error?: string
  /** A button that fills in the largest amount. */
  max?: {
    label: string
    isDisabled?: boolean
    onClick: () => void
  }
}

export const AmountInput = (props: Props) => {
  const { error, isDisabled, max, onChange, symbol, value } = props

  return (
    <Input
      type='text'
      placeholder='0'
      value={value}
      disabled={isDisabled}
      showErrors={!!error}
      onInput={(detail) => onChange(detail.value)}
    >
      <Row justifyContent='space-between'>
        <FieldLabel>{getLocale(S.BRAVE_WALLET_SWAP_FROM)}</FieldLabel>
        {max && (
          <InlineButton
            kind='plain'
            size='tiny'
            isDisabled={max.isDisabled}
            onClick={max.onClick}
          >
            {max.label}
          </InlineButton>
        )}
      </Row>
      <div slot='right-icon'>{symbol}</div>
      <div slot='errors'>{error}</div>
    </Input>
  )
}
