// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Icon from '@brave/nala/react/icon'

// types
import { BraveWallet } from '$wallet/constants/types'

// components
import {
  IconWithNetwork, //
} from '$wallet/components/shared/token_icon/token_icon'

// styles
import { ContractIcon } from '../../approvals.style'

interface Props {
  network?: BraveWallet.NetworkInfo
}

export const SpenderIcon = ({ network }: Props) => (
  <IconWithNetwork network={network}>
    <ContractIcon>
      <Icon name='contract' />
    </ContractIcon>
  </IconWithNetwork>
)
