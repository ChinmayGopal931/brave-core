// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// Stands in for $web-common/locale in tests that check the values in a text.

export const getLocale = (key: string) => key

export const formatLocale = (key: string, values: Record<string, string>) =>
  [key, ...Object.values(values)].join(' ')
