// Copyright (c) 2022 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// you can obtain one at https://mozilla.org/MPL/2.0/.
import { copyToClipboard } from './copy-to-clipboard'

describe('copyToClipboard', () => {
  const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

  afterEach(() => {
    if (previous) {
      Object.defineProperty(navigator, 'clipboard', previous)
    } else {
      Reflect.deleteProperty(navigator, 'clipboard')
    }
  })

  it('reports a successful write', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    expect(await copyToClipboard('some text')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('some text')
  })

  it('reports a failed write without a clipboard API', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    expect(await copyToClipboard('some text')).toBe(false)
  })

  it('reports a failed write when the browser denies access', async () => {
    const writeText = jest.fn().mockRejectedValue(new Error('Denied'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    expect(await copyToClipboard('some text')).toBe(false)
  })
})
