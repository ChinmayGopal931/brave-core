// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { ReceivedPayment, TransactionInfo } from '$wallet/constants/types'

// utils
import { isReceivedPayment } from '$wallet/utils/tx-utils'

// components
import {
  ReceivedPaymentModal, //
} from '../received_payment_modal/received_payment_modal'
import {
  TransactionDetailsModal, //
} from '../transaction_details_modal/transaction_details_modal'

interface Props {
  transaction: TransactionInfo | ReceivedPayment
  onClose: () => void
}

export const ActivityDetailsModal = ({ transaction, onClose }: Props) => {
  if (isReceivedPayment(transaction)) {
    return (
      <ReceivedPaymentModal
        // The browser history can replace the payment, but not its loaded memo.
        key={transaction.id}
        payment={transaction}
        onClose={onClose}
      />
    )
  }

  return (
    <TransactionDetailsModal
      transaction={transaction}
      onClose={onClose}
    />
  )
}
