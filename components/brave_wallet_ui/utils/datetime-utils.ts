// Copyright (c) 2021 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// you can obtain one at https://mozilla.org/MPL/2.0/.

const monthMap = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

export function formatDateAsRelative(
  date: Date,
  now: Date = new Date(),
  /**
   * enabling `usePrecision` will return a precise relative time of
   * (minutes:seconds) or (hours:minutes) instead of a
   * single rounded value of seconds, minutes or hours.
   */
  usePrecision?: boolean,
) {
  // the difference in milliseconds
  const diff = now.getTime() - date.getTime()

  // convert diff to seconds
  const sec = Math.floor(diff / 1000)
  if (sec < 60) {
    return `${sec}s`
  }

  // convert diff to minutes
  const min = Math.floor(diff / (1000 * 60))
  const secRemaining = sec - min * 60
  if (min < 60) {
    return usePrecision && secRemaining > 0
      ? `${min}m: ${secRemaining}s`
      : `${min}m`
  }

  // convert diff to hours
  const hour = Math.floor(diff / (1000 * 60 * 60))
  const minRemaining = min - hour * 60
  if (hour < 24) {
    return usePrecision && minRemaining > 0
      ? `${hour}h: ${minRemaining}m`
      : `${hour}h`
  }

  // convert diff to days
  const day = Math.floor(diff / (1000 * 60 * 60 * 24))
  if (day < 7) {
    return `${day}d`
  }

  // Do not display year for the current year
  if (date.getFullYear() === now.getFullYear()) {
    return `${monthMap[date.getMonth()]} ${date.getDate()}`
  }

  return `${monthMap[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
}

/** Writes a time span in one unit, like "3 hours". */
export const formatDuration = (seconds: number) => {
  const format = (value: number, unit: 'minute' | 'hour' | 'day') =>
    new Intl.NumberFormat(navigator.language, {
      style: 'unit',
      unit,
      unitDisplay: 'long',
      maximumFractionDigits: 0,
    }).format(value)
  const minutes = Math.max(1, seconds / 60)
  const hours = minutes / 60
  return minutes < 90
    ? format(minutes, 'minute')
    : hours < 48
      ? format(hours, 'hour')
      : format(hours / 24, 'day')
}

export const formatTimelineDate = (date: Date, locale = 'default') => {
  const dateTimeFormatter = new Intl.DateTimeFormat(locale, {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  })

  return dateTimeFormatter.format(new Date(date))
}
