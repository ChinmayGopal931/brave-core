// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'

// types
import { AddressMessageInfoIds, BraveWallet } from '$wallet/constants/types'

// queries
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'
import {
  useGetEthAddressChecksumQuery,
  useGetHiddenAccountsQuery,
} from '$wallet/common/slices/api.slice'

// hooks
import {
  getWalletShieldHandler, //
} from '$wallet/common/hooks/use_shielded_balance'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import Amount from '$wallet/utils/amount'
import { getAddressLabel } from '$wallet/utils/account-utils'
import { isValidEVMAddress } from '$wallet/utils/address-utils'
import {
  formatUsdc,
  getMaxShieldedPayment,
  getShieldedPaymentWarning,
  parseUsdc,
  PRIVACY_POOLS_ADDRESS,
} from '$wallet/utils/shield_utils'
import {
  validateETHAddress, //
} from '$wallet/page/screens/send/components/select_address_modal/select_address_modal'

// components
import { SummaryRow } from '$wallet/components/shared/summary_row/summary_row'
import {
  AmountInput, //
} from '$wallet/page/screens/shared-screen-components/form/amount_input'
import {
  FieldLabel, //
} from '$wallet/page/screens/shared-screen-components/form/field_label'
import { Section } from '$wallet/page/screens/shared-screen-components/section/section'
import { VisibilityInfo } from '../visibility_info/visibility_info'

// styles
import {
  Form,
  Input,
  Summary,
} from '$wallet/page/screens/shared-screen-components/form/form.style'

// The service that sends the payment keeps its price for a minute.
const PAYMENT_LIFETIME_MS = 50_000

interface Props {
  balance: BraveWallet.ShieldedBalance
  /** Lets the user pay any address if there is no receiver. */
  receiver?: BraveWallet.AccountInfo
  onSent: () => void
}

/** Pays from the private balance to an Ethereum address. */
export const SendForm = ({ balance, onSent, receiver }: Props) => {
  // state
  const [to, setTo] = React.useState('')
  const [amountText, setAmountText] = React.useState('')
  const [isBusy, setIsBusy] = React.useState(false)
  const [error, setError] = React.useState<string>()
  const [payment, setPayment] = React.useState<BraveWallet.ShieldedPayment>()
  const [sentPayment, setSentPayment] = React.useState<{
    to: string
    amount: string
    warning?: string
  }>()

  // computed
  const address = receiver?.address ?? to.trim()
  const isAddress = isValidEVMAddress(address)
  const amount = parseUsdc(amountText)
  const max = getMaxShieldedPayment(balance)
  const isTooMuch = !!amount && new Amount(amount).gt(max)

  // queries
  const { accounts } = useAccountsQuery()
  const { data: hiddenAccounts = [] } = useGetHiddenAccountsQuery()
  // An address with a typo has no checksum address.
  const { currentData: checksumAddress = '', isFetching: isCheckingAddress } =
    useGetEthAddressChecksumQuery(isAddress ? address : skipToken)

  // computed
  const addressProblem =
    isAddress && !isCheckingAddress
      ? validateETHAddress(address, checksumAddress)
      : undefined
  const hasTypo = addressProblem === AddressMessageInfoIds.invalidChecksumError
  const warning =
    isAddress && amount
      ? getShieldedPaymentWarning(
          balance,
          [...accounts, ...hiddenAccounts]
            .map((account) => account.address)
            .filter((ownAddress) => ownAddress !== receiver?.address),
          address,
          amount,
        )
      : undefined

  // effects
  React.useEffect(() => {
    if (!payment) {
      return
    }
    const timer = setTimeout(() => setPayment(undefined), PAYMENT_LIFETIME_MS)
    return () => clearTimeout(timer)
  }, [payment])

  // methods
  const onPrepare = async () => {
    if (!amount) {
      return
    }
    setIsBusy(true)
    setError(undefined)
    const { payment: preparedPayment } = await getWalletShieldHandler()
      .preparePayment(address, amount)
      .catch(() => ({ payment: null }))
    setIsBusy(false)
    if (preparedPayment) {
      setPayment(preparedPayment)
    } else {
      setError(S.BRAVE_WALLET_PRIVATE_BALANCE_PAYMENT_ERROR)
    }
  }

  const onSend = async () => {
    if (!payment) {
      return
    }
    setIsBusy(true)
    const { success } = await getWalletShieldHandler()
      .sendPayment()
      .catch(() => ({ success: false }))
    setIsBusy(false)
    setPayment(undefined)
    if (!success) {
      setError(S.BRAVE_WALLET_PRIVATE_BALANCE_UNCONFIRMED_PAYMENT_ERROR)
      return
    }
    setSentPayment({ to: address, amount: payment.receives, warning })
    setTo('')
    setAmountText('')
    onSent()
  }

  // render
  if (sentPayment) {
    return (
      <Form>
        <Alert type='success'>
          <div slot='title'>
            {formatLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_SENT_TITLE, {
              $1: formatUsdc(sentPayment.amount),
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
              value={getAddressLabel(PRIVACY_POOLS_ADDRESS)}
            />
            <SummaryRow
              label={getLocale(S.BRAVE_WALLET_SWAP_TO)}
              value={getAddressLabel(sentPayment.to)}
            />
            <SummaryRow
              label={getLocale(S.BRAVE_WALLET_SWAP_FROM)}
              value={formatUsdc(sentPayment.amount)}
            />
            {!sentPayment.warning && (
              <SummaryRow
                label={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_YOUR_ACCOUNT)}
                value={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_NOT_SHOWN)}
              />
            )}
          </Summary>
          {sentPayment.warning && (
            <Alert type='warning'>{getLocale(sentPayment.warning)}</Alert>
          )}
        </Section>
        <Button
          kind='outline'
          onClick={() => setSentPayment(undefined)}
        >
          {getLocale(S.BRAVE_WALLET_BUTTON_DONE)}
        </Button>
      </Form>
    )
  }

  return (
    <Form>
      {!receiver && (
        <Input
          type='text'
          placeholder='0x…'
          value={to}
          disabled={isBusy}
          showErrors={!!address && (!isAddress || hasTypo)}
          onInput={({ value }) => {
            setTo(value)
            setPayment(undefined)
          }}
        >
          <FieldLabel>{getLocale(S.BRAVE_WALLET_SWAP_TO)}</FieldLabel>
          <div slot='errors'>
            {getLocale(
              hasTypo
                ? S.BRAVE_WALLET_INVALID_CHECKSUM_DESCRIPTION
                : S.BRAVE_WALLET_NOT_VALID_ETH_ADDRESS,
            )}
          </div>
        </Input>
      )}
      {addressProblem === AddressMessageInfoIds.missingChecksumWarning && (
        <Alert type='warning'>
          {getLocale(S.BRAVE_WALLET_MISSING_CHECKSUM_DESCRIPTION)}
        </Alert>
      )}
      <AmountInput
        symbol='USDC'
        value={amountText}
        onChange={(value) => {
          setAmountText(value)
          setPayment(undefined)
        }}
        isDisabled={isBusy}
        error={
          isTooMuch
            ? formatLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_MAX_PAYMENT_ERROR, {
                $1: formatUsdc(max),
              })
            : undefined
        }
      />
      {warning && <Alert type='warning'>{getLocale(warning)}</Alert>}
      {payment && (
        <Summary>
          <SummaryRow
            label={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_RECEIVED_AMOUNT)}
            value={formatUsdc(payment.receives)}
          />
          <SummaryRow
            label={getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_PAYMENT_FEE)}
            value={formatUsdc(payment.fee)}
          />
        </Summary>
      )}
      {error && <Alert type='error'>{getLocale(error)}</Alert>}
      <Button
        isLoading={isBusy}
        isDisabled={!amount || !isAddress || hasTypo || isTooMuch || isBusy}
        onClick={payment ? onSend : onPrepare}
      >
        {payment
          ? formatLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_AMOUNT, {
              $1: formatUsdc(amount ?? '0'),
            })
          : getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)}
      </Button>
      <VisibilityInfo />
    </Form>
  )
}
