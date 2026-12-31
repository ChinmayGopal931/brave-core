// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Types
import type { TextProps } from '$wallet/page/screens/send/shared.styles'

// Styled Components
import { Row } from '$wallet/components/shared/style'
import { ConfirmationInfoLabel } from '../shared-panel-styles'
import { Value } from './confirmation_info_row.style'

interface Props {
  label: string
  valueColor?: TextProps['textColor']
  children: React.ReactNode
}

export const ConfirmationInfoRow = ({
  label,
  valueColor = 'primary',
  children,
}: Props) => (
  <Row
    gap='16px'
    justifyContent='space-between'
  >
    <ConfirmationInfoLabel
      textColor='primary'
      textAlign='left'
    >
      {label}
    </ConfirmationInfoLabel>
    <Value
      textColor={valueColor}
      textAlign='right'
    >
      {children}
    </Value>
  </Row>
)
