// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render } from '@testing-library/react'

// utils
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'
import {
  mockShieldExitTransaction, //
} from '$wallet/stories/mock-data/mock-shielded-balance'

// components
import { ConfirmShieldExitPanel } from './confirm_shield_exit_panel'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

describe('ConfirmShieldExitPanel', () => {
  it('shows how much returns, and to which account', async () => {
    const store = createMockStore(
      {},
      {
        accountInfos: [mockAccount],
        networks: [mockEthMainnet],
        transactionInfos: [deserializeTransaction(mockShieldExitTransaction)],
      },
    )
    const { container, findByText } = render(
      <ConfirmShieldExitPanel />,
      renderComponentOptionsWithMockStore(store),
    )
    await findByText('99.5 USDC')
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_TAKE_BACK,
    )
    expect(container).toHaveTextContent(mockAccount.name)
    expect(container).toHaveTextContent('Privacy Pools')
  })
})
