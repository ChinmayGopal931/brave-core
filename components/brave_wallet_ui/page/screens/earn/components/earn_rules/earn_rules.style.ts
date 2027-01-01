// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import NalaCollapse from '@brave/nala/react/collapse'

export const Collapse = styled(NalaCollapse)`
  width: 100%;
`

export const Rules = styled.ol`
  color: ${leo.color.text.secondary};
  font: ${leo.font.default.regular};
  margin: 0px;
  padding-left: 20px;
  text-align: left;
  & > li {
    margin-bottom: 8px;
  }
`
