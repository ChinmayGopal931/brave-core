// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'

// Shared Styles
import { Column } from '$wallet/components/shared/style'
import {
  layoutPanelWidth, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper.style'
import { ListButton } from '../shared-screen-components/list/list.style'

/** Leaves room for long names next to a rate or a price in the panel. */
export const ExploreButton = styled(ListButton)`
  @media screen and (max-width: ${layoutPanelWidth}px) {
    gap: 12px;
    padding: 12px;
  }
`

export const RateColumn = styled(Column)`
  align-items: flex-end;
  flex-shrink: 0;
  white-space: nowrap;
`
