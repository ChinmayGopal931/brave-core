// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::{fmt, str::FromStr};

use ruint::aliases::U256;
use serde::{Serialize, Serializer};

use crate::Error;

/// Millionths of a USDC. In JSON this is decimal text.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord)]
pub struct Amount(pub u128);

impl fmt::Display for Amount {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

impl FromStr for Amount {
    type Err = Error;

    fn from_str(text: &str) -> Result<Self, Error> {
        text.parse().map(Self).map_err(|_| Error::InvalidAmount)
    }
}

impl TryFrom<U256> for Amount {
    type Error = Error;

    fn try_from(word: U256) -> Result<Self, Error> {
        word.try_into().map(Self).map_err(|_| Error::InvalidNodeAnswer("amount"))
    }
}

impl From<Amount> for U256 {
    fn from(amount: Amount) -> Self {
        Self::from(amount.0)
    }
}

impl Serialize for Amount {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

/// Hundredths of a percent, at most 100 percent.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Bps(u32);

impl Bps {
    const ALL: u32 = 10_000;

    /// This part of `amount`, rounded down as in the contracts.
    pub fn of(self, amount: Amount) -> Amount {
        let (all, part) = (u128::from(Self::ALL), u128::from(self.0));
        // `amount * part` could overflow.
        Amount(amount.0 / all * part + amount.0 % all * part / all)
    }
}

impl TryFrom<U256> for Bps {
    type Error = Error;

    fn try_from(word: U256) -> Result<Self, Error> {
        word.try_into()
            .ok()
            .filter(|bps| *bps <= Self::ALL)
            .map(Self)
            .ok_or(Error::InvalidNodeAnswer("fee"))
    }
}

impl From<Bps> for U256 {
    fn from(bps: Bps) -> Self {
        Self::from(bps.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fees_are_rounded_down_and_never_overflow() {
        for (bps, amount, fee) in [
            (0, 100, 0),
            (50, 100_000_000, 500_000),
            (50, 199, 0),
            (9_999, 10_001, 9_999),
            (10_000, u128::MAX, u128::MAX),
        ] {
            let bps = Bps::try_from(U256::from(bps)).unwrap();
            assert_eq!(bps.of(Amount(amount)), Amount(fee));
        }
        assert!(Bps::try_from(U256::from(10_001)).is_err());
        assert!(Bps::try_from(U256::MAX).is_err());
    }
}
