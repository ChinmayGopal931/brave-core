/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

// What the functions of //brave/extras/private-usdc/include/shield.h return.
enum HttpMethod {
  "GET",
  "POST"
};

dictionary Request {
  required HttpMethod method;
  required DOMString url;
  // The network of the node. Older libraries only know Ethereum.
  DOMString chainId;
  // The values are strings.
  required object headers;
  DOMString body;
};

dictionary SyncResponse {
  required sequence<Request> requests;
};

dictionary Note {
  required DOMString value;
  required boolean approved;
  required long deposit;
  required DOMString depositor;
};

dictionary BalanceResponse {
  // Older libraries only know Ethereum.
  DOMString chainId;
  required DOMString ready;
  required DOMString waiting;
  required sequence<Note> notes;
  // Older libraries report only the combined result.
  boolean depositsMatchChain;
  // If not, approved notes can look like waiting ones.
  required boolean listsMatchChain;
  // These two are null until a sync was complete.
  required DOMString minimumDeposit;
  required long depositFeeBps;
};

dictionary Transaction {
  required DOMString to;
  required DOMString data;
};

dictionary DepositResponse {
  required sequence<Transaction> transactions;
};

dictionary WithdrawResponse {
  required DOMString receives;
  required DOMString fee;
  required Request request;
};

// The `interface` and `partial interface Browser` below are required by
// `json_schema_compiler`, which doesn't support types-only WebIDL schemas yet
// (see the "shared types" TODO in `IDLSchema.process()` in
// `tools/json_schema_compiler/web_idl_schema.py`).
interface ShieldedWalletResponses {};

partial interface Browser {
  static attribute ShieldedWalletResponses shieldedWalletResponses;
};
