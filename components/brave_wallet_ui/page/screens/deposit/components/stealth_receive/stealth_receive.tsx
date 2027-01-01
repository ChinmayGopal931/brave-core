// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'
import Button from '@brave/nala/react/button'
import Input from '@brave/nala/react/input'

// constants
import { STEALTH_ANNOUNCER_BLOCKS } from '$wallet/common/constants/stealth'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { reduceAddress } from '$wallet/utils/reduce-address'

// hooks
import { useCopyToClipboard } from '$wallet/common/hooks/use-copy-to-clipboard'
import {
  useGetQrCodeImageQuery,
  useGetStealthMetaAddressQuery,
  useScanStealthPaymentsMutation,
} from '$wallet/common/slices/api.slice'

// style
import { Column, LoadingRing, Text } from '$wallet/components/shared/style'
import { NewAddressText, StealthQRCode } from '../../deposit.style'

interface Props {
  chainId: string
  walletKey: string
}

export const StealthReceive = ({ chainId, walletKey }: Props) => {
  const [block, setBlock] = React.useState('')
  const { copyToClipboard, isCopied } = useCopyToClipboard()
  const {
    currentData: id,
    isFetching,
    isError,
    refetch,
  } = useGetStealthMetaAddressQuery(
    { chainId, walletKey },
    { refetchOnMountOrArgChange: true },
  )
  const { currentData: qrCode, isError: qrError } = useGetQrCodeImageQuery(
    id && !isFetching ? id : skipToken,
  )
  const [
    check,
    { data: scan, isLoading: scanning, isError: scanFailed, originalArgs },
  ] = useScanStealthPaymentsMutation()

  const previousEnd = scan
    ? scan.fromBlock - 1
    : (originalArgs?.throughBlock ?? 0)
  const throughBlock = block ? Number(block) : previousEnd
  const validBlock =
    /^\d{0,10}$/.test(block)
    && throughBlock >= (STEALTH_ANNOUNCER_BLOCKS[chainId] ?? 0)
    && throughBlock <= 0xffffffff

  React.useEffect(() => {
    if (id && !isFetching && !isError) {
      check({ chainId, throughBlock: 0 })
    }
  }, [chainId, id, isFetching, isError, check])

  if (isFetching) {
    return <LoadingRing />
  }

  if (!id || isError) {
    return (
      <Column gap='8px'>
        <NewAddressText role='alert'>
          {getLocale(S.BRAVE_WALLET_STEALTH_UNAVAILABLE)}
        </NewAddressText>
        <Button
          kind='plain'
          onClick={refetch}
        >
          {getLocale(S.BRAVE_WALLET_BUTTON_RETRY)}
        </Button>
      </Column>
    )
  }

  return (
    <Column gap='12px'>
      <NewAddressText textColor='secondary'>
        {getLocale(S.BRAVE_WALLET_STEALTH_DESCRIPTION)}
      </NewAddressText>
      <Button
        kind='outline'
        onClick={() => copyToClipboard(id)}
      >
        {getLocale(
          isCopied ? S.BRAVE_WALLET_BUTTON_COPIED : S.BRAVE_WALLET_STEALTH_COPY,
        )}
      </Button>
      {qrCode ? (
        <StealthQRCode
          src={qrCode}
          alt={getLocale(S.BRAVE_WALLET_STEALTH_QR)}
        />
      ) : (
        !qrError && <LoadingRing />
      )}
      <Column
        gap='8px'
        aria-live='polite'
      >
        {scanFailed && (
          <NewAddressText role='alert'>
            {getLocale(S.BRAVE_WALLET_STEALTH_SCAN_ERROR)}
          </NewAddressText>
        )}
        {scan && !scanFailed && !scanning && (
          <>
            <Text textColor='secondary'>
              {formatLocale(S.BRAVE_WALLET_STEALTH_RANGE, {
                $1: String(scan.fromBlock),
                $2: String(scan.toBlock),
              })}
            </Text>
            {scan.addresses.map((address) => (
              <Text
                key={address}
                title={address}
              >
                {reduceAddress(address)}
              </Text>
            ))}
            <NewAddressText textColor='secondary'>
              {getLocale(
                scan.addresses.length
                  ? S.BRAVE_WALLET_STEALTH_MATCHES
                  : S.BRAVE_WALLET_STEALTH_EMPTY,
              )}
            </NewAddressText>
          </>
        )}
      </Column>
      <Button
        kind='plain'
        isLoading={scanning}
        isDisabled={scanning}
        onClick={() => {
          setBlock('')
          check({ chainId, throughBlock: 0 })
        }}
      >
        {getLocale(S.BRAVE_WALLET_STEALTH_CHECK)}
      </Button>
      <NewAddressText textColor='secondary'>
        {getLocale(S.BRAVE_WALLET_STEALTH_HISTORY)}
      </NewAddressText>
      <Column gap='8px'>
        <Input
          type='text'
          value={block}
          onInput={({ value }) => setBlock(value)}
        >
          {getLocale(S.BRAVE_WALLET_STEALTH_BLOCK)}
        </Input>
        <Button
          kind='outline'
          size='small'
          isDisabled={scanning || !validBlock}
          onClick={() => {
            check({ chainId, throughBlock })
            setBlock('')
          }}
        >
          {getLocale(S.BRAVE_WALLET_STEALTH_RECOVER)}
        </Button>
      </Column>
    </Column>
  )
}
