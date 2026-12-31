// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render } from '@testing-library/react'

// Types
import { BraveWallet, SwapProviderNameMapping } from '$wallet/constants/types'

// Utils
import { loadTimeData } from '$web-common/loadTimeData'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Components
import { SwapProviders } from './swap_providers'

const { kAuto, kGasless, kLiFi } = BraveWallet.SwapProvider

describe('SwapProviders', () => {
  it.each([
    ['on', true],
    ['off', false],
  ])('lists swaps without ETH if the feature is %s: %s', (_, isEnabled) => {
    jest.spyOn(loadTimeData, 'getBoolean').mockReturnValue(isEnabled)
    const { container } = render(
      <SwapProviders
        selectedProvider={kAuto}
        onChangeSwapProvider={() => {}}
        availableProvidersForSwap={[kAuto, kLiFi, kGasless]}
      />,
      renderComponentOptionsWithMockStore(createMockStore({})),
    )
    expect(container).toHaveTextContent(SwapProviderNameMapping[kLiFi])
    expect(
      container.textContent?.includes(SwapProviderNameMapping[kGasless]),
    ).toBe(isEnabled)
  })
})
