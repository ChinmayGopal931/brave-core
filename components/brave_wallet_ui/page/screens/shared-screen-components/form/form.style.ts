// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import NalaButton from '@brave/nala/react/button'
import NalaDropdown from '@brave/nala/react/dropdown'
import NalaInput from '@brave/nala/react/input'

// Shared Styles
import { Column } from '$wallet/components/shared/style'

export const Form = styled(Column)`
  align-items: stretch;
  gap: 16px;
  margin: 24px 0px;
  width: 100%;
`

export const Input = styled(NalaInput)`
  width: 100%;
`

export const Dropdown = styled(NalaDropdown)`
  width: 100%;
`

/** Nala's buttons take all the space that they can get. */
export const InlineButton = styled(NalaButton)`
  flex: 0 0 auto;
`

export const Summary = styled(Column)`
  align-items: stretch;
  background-color: ${leo.color.container.highlight};
  border-radius: ${leo.radius.l};
  gap: 8px;
  padding: 16px;
  width: 100%;
`
