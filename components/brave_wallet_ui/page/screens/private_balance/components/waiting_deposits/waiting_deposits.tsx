// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import Alert from '@brave/nala/react/alert'
import Button from '@brave/nala/react/button'

// types
import { BraveWallet } from '$wallet/constants/types'

// queries
import { useAccountsQuery } from '$wallet/common/slices/api.slice.extra'
import {
  useGetNetworkQuery,
  useSendEvmTransactionMutation,
} from '$wallet/common/slices/api.slice'

// hooks
import {
  getWalletShieldHandler, //
} from '$wallet/common/hooks/use_shielded_balance'

// utils
import { getLocale } from '$web-common/locale'
import { getAddressLabel } from '$wallet/utils/account-utils'
import { formatUsdc } from '$wallet/utils/shield_utils'

// styles
import { Column, Row, Text } from '$wallet/components/shared/style'

interface Props {
  notes: BraveWallet.ShieldedNote[]
  isTakingBack: boolean
}

/** Offers a public exit for deposits with pending or unknown approval. */
export const WaitingDeposits = ({ notes, isTakingBack }: Props) => {
  // state
  const [openDeposit, setOpenDeposit] = React.useState<number>()
  const [hasFailed, setHasFailed] = React.useState(false)

  // queries
  const { accounts } = useAccountsQuery()
  const { data: network } = useGetNetworkQuery({
    chainId: BraveWallet.MAINNET_CHAIN_ID,
    coin: BraveWallet.CoinType.ETH,
  })
  const [sendEvmTransaction] = useSendEvmTransactionMutation()

  // methods
  const findDepositor = ({ depositor }: BraveWallet.ShieldedNote) =>
    accounts.find(
      ({ accountId, address }) =>
        accountId.coin === BraveWallet.CoinType.ETH
        && address.toLowerCase() === depositor.toLowerCase(),
    )

  const onTakeBack = async (
    { deposit }: BraveWallet.ShieldedNote,
    fromAccount: BraveWallet.AccountInfo,
  ) => {
    if (!network) {
      return
    }
    setOpenDeposit(deposit)
    setHasFailed(false)
    try {
      const { transaction } = await getWalletShieldHandler().createExit(deposit)
      if (transaction) {
        await sendEvmTransaction({
          network,
          fromAccount,
          to: transaction.to,
          value: '0x0',
          data: transaction.data,
          gasLimit: '',
        }).unwrap()
      } else {
        setHasFailed(true)
      }
    } catch {
      setHasFailed(true)
    } finally {
      setOpenDeposit(undefined)
    }
  }

  // render
  return (
    <Column
      alignItems='stretch'
      gap='12px'
      margin='0px 0px 24px 0px'
      width='100%'
    >
      {notes.map((note) => {
        const account = findDepositor(note)
        return (
          <Row
            key={note.deposit}
            gap='16px'
            justifyContent='space-between'
          >
            <Column alignItems='flex-start'>
              <Text
                variant='default.semibold'
                textColor='primary'
              >
                {formatUsdc(note.value)}
              </Text>
              <Text
                variant='small.regular'
                textColor='secondary'
              >
                {account?.name ?? getAddressLabel(note.depositor)}
              </Text>
            </Column>
            <div>
              <Button
                kind='outline'
                size='small'
                isLoading={openDeposit === note.deposit}
                isDisabled={
                  !account
                  || !network
                  || isTakingBack
                  || openDeposit !== undefined
                }
                onClick={() => account && onTakeBack(note, account)}
              >
                {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_TAKE_BACK)}
              </Button>
            </div>
          </Row>
        )
      })}
      <Text
        variant='small.regular'
        textColor='tertiary'
        textAlign='left'
      >
        {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_TAKE_BACK_DESCRIPTION)}
      </Text>
      {hasFailed && (
        <Alert type='error'>
          {getLocale(S.BRAVE_WALLET_PRIVATE_BALANCE_TAKE_BACK_ERROR)}
        </Alert>
      )}
    </Column>
  )
}
