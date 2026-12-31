// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import Icon from '@brave/nala/react/icon'

// Shared Styles
import { Row } from '$wallet/components/shared/style'

export const ShieldIcon = styled(Icon)`
  --leo-icon-size: 20px;
  color: ${leo.color.icon.interactive};
`

export const WaitingRow = styled(Row)`
  --leo-progressring-size: 16px;
  gap: 8px;
  justify-content: flex-start;
  margin-top: 8px;
`

export const Amounts = styled(Row)`
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-start;
`
