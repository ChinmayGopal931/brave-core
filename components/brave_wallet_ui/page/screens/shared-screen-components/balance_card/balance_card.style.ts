// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'

// Shared Styles
import { Column } from '$wallet/components/shared/style'

export const BalanceCard = styled(Column)`
  align-items: flex-start;
  background-color: ${leo.color.primary[10]};
  border-radius: ${leo.radius.xl};
  gap: 4px;
  margin-bottom: 24px;
  overflow-wrap: anywhere;
  padding: 24px;
  width: 100%;
`
