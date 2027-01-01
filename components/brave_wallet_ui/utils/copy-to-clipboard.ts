// Copyright (c) 2021 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// you can obtain one at https://mozilla.org/MPL/2.0/.
export const copyToClipboard = async (data: string): Promise<boolean> => {
  try {
    if (!navigator.clipboard?.writeText) {
      return false
    }
    await navigator.clipboard.writeText(data)
    return true
  } catch {
    return false
  }
}

export const clearClipboard = () => {
  return copyToClipboard('')
}
