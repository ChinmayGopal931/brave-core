// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// components
import { CreateNetworkIcon } from '../create-network-icon'
import { withPlaceholderIcon } from '../create-placeholder-icon'

// styles
import { AssetIcon, Badge, Wrapper } from './token_icon.style'

const AssetIconWithPlaceholder = withPlaceholderIcon(AssetIcon, {
  size: 'big',
  marginLeft: 0,
  marginRight: 0,
})

interface IconWithNetworkProps {
  network?: BraveWallet.NetworkInfo
}

/** Shows an icon with the network in its corner. */
export const IconWithNetwork = ({
  children,
  network,
}: React.PropsWithChildren<IconWithNetworkProps>) => (
  <Wrapper>
    {children}
    {network && (
      <Badge>
        <CreateNetworkIcon
          network={network}
          size='tiny'
        />
      </Badge>
    )}
  </Wrapper>
)

interface TokenIconProps extends IconWithNetworkProps {
  token?: BraveWallet.BlockchainToken
}

export const TokenIcon = ({ network, token }: TokenIconProps) => (
  <IconWithNetwork network={network}>
    <AssetIconWithPlaceholder asset={token} />
  </IconWithNetwork>
)
