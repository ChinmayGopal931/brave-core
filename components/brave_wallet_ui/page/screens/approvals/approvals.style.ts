// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import Icon from '@brave/nala/react/icon'

// Shared Styles
import { Row, WalletButton } from '$wallet/components/shared/style'
import { ListRow } from '../shared-screen-components/list/list.style'

export const Controls = styled(Row)`
  flex-wrap: wrap;
  gap: 12px;
  justify-content: space-between;
  margin: 24px 0px;
`

export const GroupHeader = styled(ListRow)`
  background-color: ${leo.color.page.background};
`

export const ContractIcon = styled(Row)`
  --leo-icon-size: 20px;
  background-color: ${leo.color.container.highlight};
  border-radius: ${leo.radius.m};
  color: ${leo.color.icon.default};
  height: 40px;
  width: 40px;
`

export const AddressButton = styled(WalletButton)`
  --leo-icon-size: 14px;
  align-items: center;
  background: none;
  border: none;
  color: ${leo.color.text.primary};
  cursor: pointer;
  display: flex;
  font: ${leo.font.default.semibold};
  gap: 4px;
  padding: 0px;
  text-align: left;
  &:hover {
    color: ${leo.color.text.interactive};
  }
`

export const EmptyIcon = styled(Icon)`
  --leo-icon-size: 48px;
  color: ${leo.color.systemfeedback.successIcon};
`
