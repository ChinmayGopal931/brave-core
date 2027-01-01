// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// components
import {
  WalletPageStory, //
} from '$wallet/stories/wrappers/wallet-page-story-wrapper'
import { ReceivedPaymentModal } from './received_payment_modal'

// mocks
import {
  mockReceivedPayment, //
} from '$wallet/stories/mock-data/mock-transaction-info'

export const _ReceivedPaymentModal = {
  render: () => (
    <WalletPageStory>
      <ReceivedPaymentModal
        payment={mockReceivedPayment}
        onClose={() => {}}
      />
    </WalletPageStory>
  ),
}

export default {
  title: 'Wallet/Desktop/Components/Popup Modals/Received payment',
  component: ReceivedPaymentModal,
}
