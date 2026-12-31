// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import Icon from '@brave/nala/react/icon'

// Shared Styles
import { Column, Row, ScrollableColumn } from '$wallet/components/shared/style'

export const StyledWrapper = styled(ScrollableColumn)`
  /* The address of the recipient is one long word. */
  overflow-wrap: anywhere;
`

export const Amounts = styled(Row)`
  align-items: flex-start;
  background-color: ${leo.color.page.background};
  border-radius: ${leo.radius.xl};
  gap: 16px;
  margin: 16px 0px;
  padding: 24px 16px;
`

export const StepIcon = styled(Icon)<{
  color: 'default' | 'success' | 'error'
}>`
  --leo-icon-size: 24px;
  color: ${(p) =>
    p.color === 'success'
      ? leo.color.systemfeedback.successIcon
      : p.color === 'error'
        ? leo.color.systemfeedback.errorIcon
        : leo.color.icon.default};
  margin-top: 8px;
`

export const Progress = styled.div`
  --leo-progressring-size: 24px;
  margin-top: 8px;
`

export const Details = styled(Column)`
  gap: 12px;
  width: 100%;
`
