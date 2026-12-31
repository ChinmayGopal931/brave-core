// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Styled Components
import { Row, Text } from '../style'
import { Label } from './summary_row.style'

interface Props {
  label: string
  value: string
}

export const SummaryRow = ({ label, value }: Props) => (
  <Row
    gap='16px'
    justifyContent='space-between'
  >
    <Label
      variant='default.regular'
      textColor='secondary'
      textAlign='left'
    >
      {label}
    </Label>
    <Text
      variant='default.semibold'
      textColor='primary'
      textAlign='right'
    >
      {value}
    </Text>
  </Row>
)
