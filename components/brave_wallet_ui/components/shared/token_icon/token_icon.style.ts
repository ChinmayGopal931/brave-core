// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'

// Shared Styles
import { AssetIconFactory, AssetIconProps, Row } from '../style'

export const AssetIcon = styled(
  AssetIconFactory<AssetIconProps>({
    width: '40px',
    height: 'auto',
  }),
)`
  border-radius: 50%;
`

export const Wrapper = styled(Row)`
  flex-shrink: 0;
  height: 40px;
  position: relative;
  width: 40px;
`

export const Badge = styled.div`
  bottom: -2px;
  position: absolute;
  right: -4px;
`
