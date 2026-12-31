// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import Icon from '@brave/nala/react/icon'
import LeoProgressBar from '@brave/nala/react/progressBar'
import LeoProgressRing from '@brave/nala/react/progressRing'
import * as leo from '@brave/nala/tokens/css/variables'

// Shared Styles
import { Column } from '../style'

export const StyledWrapper = styled(Column)`
  border: 1px solid ${leo.color.divider.subtle};
  border-radius: ${leo.radius.l};
  padding: 12px 16px;
  gap: 10px;
`

export const ProgressBar = styled(LeoProgressBar)`
  width: 100%;
  --leo-progressbar-height: 6px;
`

export const ProgressRing = styled(LeoProgressRing).attrs({
  mode: 'indeterminate',
})`
  --leo-progressring-size: 16px;
  --leo-progressring-stroke-width: 2px;
`

export const WarningIcon = styled(Icon).attrs({
  name: 'warning-triangle-filled',
})`
  --leo-icon-size: 20px;
  color: ${leo.color.systemfeedback.warningIcon};
`
