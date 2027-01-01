// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// Hooks
import { useDisabledDelay } from '$wallet/common/hooks/use_disabled_delay'
import { useWalletSiteInfo } from '$wallet/common/hooks/use_wallet_site_info'

// Utils
import { clickButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  mockUniswapOriginInfo, //
} from '$wallet/stories/mock-data/mock-origin-info'

// Components
import { ConnectWithSite } from './connect-with-site-panel'

jest.mock('$wallet/common/hooks/use_disabled_delay')
jest.mock('$wallet/common/hooks/use_wallet_site_info')

describe('ConnectWithSite', () => {
  it('warns about a website until it is connected', async () => {
    jest.mocked(useDisabledDelay).mockReturnValue(false)
    jest.mocked(useWalletSiteInfo).mockReturnValue({
      isPopular: false,
      similarHost: 'app.uniswap.org',
      visitCount: 0,
      firstVisitTime: undefined,
    })
    await act(async () =>
      render(
        <ConnectWithSite
          originInfo={mockUniswapOriginInfo}
          accountIdsToConnect={[mockAccount.accountId]}
        />,
        renderComponentOptionsWithMockStore(
          createMockStore({}, { accountInfos: [mockAccount] }),
        ),
      ),
    )
    const warning = S.BRAVE_WALLET_SAFETY_SIMILAR_SITE_TITLE
    expect(screen.getByText(warning)).toBeInTheDocument()
    await act(async () => screen.getByText(mockAccount.name).click())
    await clickButton(S.BRAVE_WALLET_CONNECT_WITH_SITE_NEXT)
    expect(
      screen.getByText(S.BRAVE_WALLET_CONNECT_PERMITTED_LABEL),
    ).toBeInTheDocument()
    expect(screen.getByText(warning)).toBeInTheDocument()
  })
})
