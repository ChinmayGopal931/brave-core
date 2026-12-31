// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import Icon from '@brave/nala/react/icon'

// Shared Styles
import { Row, WalletButton } from '$wallet/components/shared/style'
import {
  layoutPanelWidth, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper.style'

export const Wrapper = styled(Row)`
  align-items: stretch;
  gap: 12px;
  padding: 0px 32px 24px;
  @media screen and (max-width: ${layoutPanelWidth}px) {
    gap: 8px;
    padding: 0px 16px 16px;
  }
`

export const Shortcut = styled(WalletButton)`
  align-items: flex-start;
  background-color: ${leo.color.container.background};
  border: 1px solid ${leo.color.divider.subtle};
  border-radius: ${leo.radius.l};
  cursor: pointer;
  display: flex;
  flex: 1;
  flex-direction: column;
  font-family: inherit;
  gap: 2px;
  min-width: 0px;
  padding: 12px;
  text-align: left;
  &:hover,
  &:focus-visible {
    background-color: ${leo.color.container.highlight};
  }
`

export const ShortcutIcon = styled(Icon)`
  --leo-icon-size: 20px;
  color: ${leo.color.icon.interactive};
  margin-bottom: 4px;
`
