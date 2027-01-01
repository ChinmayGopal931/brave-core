// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import {
  emptyNetworksRegistry,
  networkEntityAdapter,
  networkSelectors,
} from './network.entity'

// mocks
import {
  mockEthMainnet,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'

const networksRegistry = {
  ...emptyNetworksRegistry,
  ...networkEntityAdapter.setAll(networkEntityAdapter.getInitialState(), [
    mockEthMainnet,
    mockSolanaMainnetNetwork,
  ]),
  swapChainIds: [mockEthMainnet.chainId],
}

describe('network entity', () => {
  it.each(['selectVisibleNetworks', 'selectSwapNetworks'] as const)(
    '%s keeps its list when a query without data is read in between',
    (selector) => {
      const networks = networkSelectors[selector](networksRegistry)
      const noNetworks = networkSelectors[selector](undefined)

      expect(networks).not.toHaveLength(0)
      expect(noNetworks).toHaveLength(0)
      expect(networkSelectors[selector](networksRegistry)).toBe(networks)
      expect(networkSelectors[selector](undefined)).toBe(noNetworks)
    },
  )
})
