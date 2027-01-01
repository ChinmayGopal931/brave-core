// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import styled from 'styled-components'
import * as leo from '@brave/nala/tokens/css/variables'
import Icon from '@brave/nala/react/icon'
import Toggle from '@brave/nala/react/toggle'

// Shared Styles
import { Column, Row, Text } from '$wallet/components/shared/style'
import {
  layoutPanelWidth, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper.style'

export const CardWrapper = styled(Row)<{ hasWarning: boolean }>`
  background-color: ${(p) =>
    p.hasWarning
      ? leo.color.systemfeedback.warningBackground
      : leo.color.systemfeedback.successBackground};
  align-items: flex-start;
  border-radius: ${leo.radius.xl};
  flex-wrap: wrap;
  gap: 20px;
  justify-content: flex-start;
  margin-bottom: 32px;
  padding: 24px;
  transition: background-color 300ms ease-out;
`

export const IpAddressIcon = styled(Icon)<{ hasWarning: boolean }>`
  --leo-icon-size: 32px;
  color: ${(p) =>
    p.hasWarning
      ? leo.color.systemfeedback.warningIcon
      : leo.color.systemfeedback.successIcon};
`

export const TorToggles = styled(Column)`
  align-items: flex-end;
  gap: 16px;
  margin-left: auto;
`

export const TorToggle = styled(Toggle)`
  --leo-toggle-label-flex-direction: row-reverse;
  --leo-toggle-label-gap: 12px;
`

export const IpAddress = styled.span<{ isLarge?: boolean }>`
  color: ${leo.color.text.primary};
  font: ${(p) => (p.isLarge ? leo.font.heading.h2 : leo.font.default.regular)};
  font-family: ui-monospace, monospace;
  letter-spacing: 0;
  overflow-wrap: anywhere;
`

export const AccountStatus = styled.div`
  flex-shrink: 0;
  margin-left: auto;
  max-width: 60%;
  text-align: right;
`

export const OperatorIcon = styled.div`
  align-items: center;
  background-color: ${leo.color.container.highlight};
  border-radius: ${leo.radius.m};
  color: ${leo.color.text.secondary};
  display: flex;
  flex-shrink: 0;
  font: ${leo.font.large.semibold};
  height: 40px;
  justify-content: center;
  width: 40px;
`

/** Puts what a company knows below its name if there is no space next to it. */
export const OperatorFacts = styled(Row)`
  flex: 1;
  flex-wrap: wrap;
  gap: 8px 16px;
  justify-content: space-between;
`

export const KnownFacts = styled(Column)`
  align-items: flex-end;
  gap: 6px;
  @media screen and (max-width: ${layoutPanelWidth}px) {
    align-items: flex-start;
  }
`

export const AccountIcons = styled(Row)`
  & > *:not(:first-child) {
    margin-left: -8px;
  }
  & > * {
    border: 2px solid ${leo.color.container.background};
    box-sizing: content-box;
  }
`

export const ServerList = styled(Column)`
  background-color: ${leo.color.page.background};
  gap: 12px;
  padding: 16px 16px 16px 72px;
  width: 100%;
`

export const RequestCount = styled(Text)`
  flex-shrink: 0;
`

export const ExpandIcon = styled(Icon)<{ isExpanded: boolean }>`
  --leo-icon-size: 20px;
  color: ${leo.color.icon.default};
  flex-shrink: 0;
  transform: ${(p) => (p.isExpanded ? 'rotate(180deg)' : 'unset')};
  transition: transform 200ms ease-out;
`
