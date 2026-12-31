// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render, screen } from '@testing-library/react'

// Types
import { BraveWallet } from '$wallet/constants/types'

// Utils
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount, mockEthAccount } from '$wallet/common/constants/mocks'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'
import {
  createMockContractCall, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { ConfirmTransactionPanel } from './confirm-transaction-panel'

describe('ConfirmTransactionPanel', () => {
  it.each([
    [
      'another account of the user',
      mockEthAccount.address,
      S.BRAVE_WALLET_SAFETY_OWN_ACCOUNT_TITLE,
    ],
    [
      'an address that never got a payment',
      '0x9999999999999999999999999999999999999999',
      S.BRAVE_WALLET_SAFETY_NEW_ADDRESS_TITLE,
    ],
  ])('tells if an NFT goes to %s', async (_, recipient, title) => {
    const transaction = createMockContractCall(
      {
        to: '0x3333333333333333333333333333333333333333',
        value: '0x0',
        data: [],
      },
      {
        txType: BraveWallet.TransactionType.ERC721SafeTransferFrom,
        txArgs: [mockAccount.address, recipient, '0x1'],
        effectiveRecipient: recipient,
      },
    )
    render(
      <ConfirmTransactionPanel />,
      renderComponentOptionsWithMockStore(
        createMockStore(
          {},
          {
            accountInfos: [mockAccount, mockEthAccount],
            networks: [mockEthMainnet],
            transactionInfos: [deserializeTransaction(transaction)],
          },
        ),
      ),
    )
    expect(await screen.findByText(title)).toBeInTheDocument()
  })
})
