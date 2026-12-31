// Copyright (c) 2023 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Styled Components
import {
  HeaderWrapper,
  BraveLogo,
  SettingsButton,
  SettingsIcon,
} from './tab-header.style'
import { Row } from '../../send/shared.styles'
import { Row as ActionsRow } from '$wallet/components/shared/style'

// Components
import {
  WalletSettingsMenu, //
} from '$wallet/page/components/wallet_menus/wallet_settings_menu'
import { TorStatus } from '$wallet/page/components/tor_status/tor_status'

export interface Props {
  hideHeaderMenu?: boolean
}

export const TabHeader = (props: Props) => {
  const { hideHeaderMenu } = props

  // render
  return (
    <HeaderWrapper>
      <Row
        rowHeight='full'
        verticalAlign='center'
      >
        <BraveLogo />
      </Row>
      <ActionsRow
        gap='12px'
        width='unset'
      >
        <TorStatus />
        {!hideHeaderMenu && (
          <WalletSettingsMenu>
            <SettingsButton slot='anchor-content'>
              <SettingsIcon name='more-vertical' />
            </SettingsButton>
          </WalletSettingsMenu>
        )}
      </ActionsRow>
    </HeaderWrapper>
  )
}

export default TabHeader
