// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'

// constants
import { PrivacyPoolsName } from '$wallet/common/constants/registry'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { getAddressLabel } from '$wallet/utils/account-utils'
import { formatUsdc } from '$wallet/utils/shield_utils'

// components
import { SummaryRow } from '$wallet/components/shared/summary_row/summary_row'
import { Section } from '$wallet/page/screens/shared-screen-components/section/section'

// styles
import { Column } from '$wallet/components/shared/style'
import { Summary } from '$wallet/page/screens/shared-screen-components/form/form.style'

export interface SentPayment {
  to: string
  amount: string
  warning?: string
  /** If not, the payment can still arrive. */
  isConfirmed: boolean
}

interface Props {
  payment: SentPayment
  onClose: () => void
}

/** Tells if a private payment was sent, and what others can see of it. */
export const PaymentResult = ({ payment, onClose }: Props) => {
  const { amount, isConfirmed, to, warning } = payment
  const ref = React.useRef<HTMLDivElement>(null)

  // effects
  // The button that sent the payment can be far below.
  React.useEffect(() => {
    ref.current?.scrollIntoView({ block: 'center' })
  }, [payment])

  // render
  return (
    <Column
      ref={ref}
      alignItems='stretch'
      gap='16px'
      width='100%'
    >
      {isConfirmed ? (
        <>
          <Alert type='success'>
            <div slot='title'>
              {formatLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_SENT_TITLE, {
                $1: formatUsdc(amount),
              })}
            </div>
            {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_SENT_DESCRIPTION)}
          </Alert>
          <Section
            title={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_VISIBILITY_TITLE)}
          >
            <Summary>
              <SummaryRow
                label={getLocale(S.BRAVE_WALLET_FROM)}
                value={PrivacyPoolsName}
              />
              <SummaryRow
                label={getLocale(S.BRAVE_WALLET_SWAP_TO)}
                value={getAddressLabel(to)}
              />
              <SummaryRow
                label={getLocale(S.BRAVE_WALLET_SWAP_FROM)}
                value={formatUsdc(amount)}
              />
              {!warning && (
                <SummaryRow
                  label={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_YOUR_ACCOUNT)}
                  value={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_NOT_SHOWN)}
                />
              )}
            </Summary>
            {warning && <Alert type='warning'>{getLocale(warning)}</Alert>}
          </Section>
        </>
      ) : (
        <Alert type='error'>
          {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_UNCONFIRMED_PAYMENT_ERROR)}
        </Alert>
      )}
      <Button
        kind='outline'
        onClick={onClose}
      >
        {getLocale(S.BRAVE_WALLET_BUTTON_DONE)}
      </Button>
    </Column>
  )
}
