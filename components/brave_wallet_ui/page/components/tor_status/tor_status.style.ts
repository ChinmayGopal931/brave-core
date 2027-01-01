// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import Icon from '@brave/nala/react/icon'

// Shared Styles
import { WalletButton } from '$wallet/components/shared/style'

export const TorButton = styled(WalletButton)`
  align-items: center;
  background-color: ${leo.color.container.background};
  border: none;
  border-radius: ${leo.radius.full};
  box-shadow: ${leo.effect.elevation['01']};
  color: ${leo.color.text.primary};
  cursor: pointer;
  display: flex;
  font: ${leo.font.small.semibold};
  gap: 8px;
  height: 40px;
  padding: 0px 16px 0px 12px;
  &:hover {
    background-color: ${leo.color.container.interactive};
  }
`

export const TorIcon = styled(Icon)`
  --leo-icon-size: 20px;
  color: ${leo.color.icon.default};
`

export const StatusDot = styled.div<{ isConnected: boolean }>`
  background-color: ${(p) =>
    p.isConnected
      ? leo.color.systemfeedback.successIcon
      : leo.color.systemfeedback.warningIcon};
  border-radius: ${leo.radius.full};
  height: 8px;
  width: 8px;
`
