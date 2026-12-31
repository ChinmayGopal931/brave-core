// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'

// Shared Styles
import { AmountText } from '../allow_spend_panel/allow_spend_panel.style'

/** An unknown token can have a very long symbol. */
export const Value = styled(AmountText)`
  flex-shrink: 0;
  max-width: 70%;
  overflow-wrap: anywhere;
`
