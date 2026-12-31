// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import Icon from '@brave/nala/react/icon'

// types
import { SafetyCheck } from '$wallet/utils/safety_check_utils'

// Shared Styles
import { Column, Row } from '$wallet/components/shared/style'

type Level = SafetyCheck['level']

const iconColors: Record<Level, string> = {
  ok: leo.color.systemfeedback.successIcon,
  info: leo.color.systemfeedback.infoIcon,
  warning: leo.color.systemfeedback.warningIcon,
  danger: leo.color.systemfeedback.errorIcon,
}

const backgroundColors: Record<Level, string> = {
  ok: leo.color.container.highlight,
  info: leo.color.container.highlight,
  warning: leo.color.systemfeedback.warningBackground,
  danger: leo.color.systemfeedback.errorBackground,
}

export const List = styled(Column)`
  gap: 8px;
  width: 100%;
`

export const Item = styled(Row)<{ level: Level }>`
  align-items: flex-start;
  background-color: ${(p) => backgroundColors[p.level]};
  border-radius: ${leo.radius.m};
  gap: 8px;
  justify-content: flex-start;
  padding: 8px 12px;
`

export const LevelIcon = styled(Icon)<{ level: Level }>`
  --leo-icon-size: 18px;
  color: ${(p) => iconColors[p.level]};
  flex-shrink: 0;
`
