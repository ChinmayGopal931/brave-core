// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import Icon from '@brave/nala/react/icon'

// Shared Styles
import { Column, Row, WalletButton } from '$wallet/components/shared/style'

export const List = styled(Column)`
  align-items: stretch;
  border: 1px solid ${leo.color.divider.subtle};
  border-radius: ${leo.radius.l};
  overflow: hidden;
  overflow-wrap: anywhere;
  width: 100%;
  & > :not(:first-child) {
    border-top: 1px solid ${leo.color.divider.subtle};
  }
`

export const ListRow = styled(Row)`
  gap: 16px;
  justify-content: flex-start;
  min-height: 72px;
  padding: 12px 16px;
`

export const ListButton = styled(WalletButton)`
  align-items: center;
  background: none;
  border: none;
  cursor: pointer;
  display: flex;
  font-family: inherit;
  gap: 16px;
  min-height: 72px;
  outline-offset: -2px;
  padding: 12px 16px;
  width: 100%;
  &:hover,
  &:focus-visible {
    background-color: ${leo.color.container.highlight};
  }
`

export const ListIcon = styled(Icon)`
  --leo-icon-size: 20px;
  color: ${leo.color.icon.default};
  flex-shrink: 0;
`
