// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// options
import { ExploreNavOptions } from '$wallet/options/nav-options'

// components
import {
  ExploreWeb3Header, //
} from '$wallet/page/components/card_headers/explorer_web3_header'
import {
  WalletPageWrapper, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper'
import {
  SegmentedControl, //
} from '$wallet/components/shared/segmented_control/segmented_control'

// styles
import { Row } from '$wallet/components/shared/style'

/** Shows the tabs of Explore and the page of the selected one. */
export const ExplorePage = ({ children }: React.PropsWithChildren) => (
  <WalletPageWrapper
    wrapContentInBox
    cardHeader={<ExploreWeb3Header />}
    useCardInPanel
  >
    {ExploreNavOptions.length > 1 && (
      <Row
        justifyContent='flex-start'
        margin='0px 0px 24px'
      >
        <SegmentedControl
          navOptions={ExploreNavOptions}
          maxWidth='384px'
        />
      </Row>
    )}
    {children}
  </WalletPageWrapper>
)
