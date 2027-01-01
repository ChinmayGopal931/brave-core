/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/zcash/zcash_pir_library.h"

#include <string_view>
#include <utility>

#include "base/compiler_specific.h"
#include "base/containers/span.h"
#include "base/files/file_path.h"
#include "base/json/json_reader.h"
#include "base/logging.h"
#include "base/memory/raw_ptr.h"
#include "base/native_library.h"
#include "base/numerics/safe_conversions.h"
#include "base/scoped_native_library.h"
#include "base/strings/string_number_conversions.h"
#include "base/task/single_thread_task_runner.h"
#include "base/task/thread_pool.h"
#include "base/values.h"
#include "brave/extras/zcash-pir/include/zcash_pir.h"

namespace brave_wallet {

namespace {

struct Functions {
  decltype(&zcash_pir_new) create = nullptr;
  decltype(&zcash_pir_delete) destroy = nullptr;
  decltype(&zcash_pir_free) free_text = nullptr;
  decltype(&zcash_pir_next) next = nullptr;
};

template <typename Function>
bool FindFunction(const base::ScopedNativeLibrary& library,
                  const char* name,
                  Function*& function) {
  function = reinterpret_cast<Function*>(library.GetFunctionPointer(name));
  return !!function;
}

bool FindFunctions(const base::ScopedNativeLibrary& library,
                   Functions& functions) {
  return FindFunction(library, "zcash_pir_new", functions.create) &&
         FindFunction(library, "zcash_pir_delete", functions.destroy) &&
         FindFunction(library, "zcash_pir_free", functions.free_text) &&
         FindFunction(library, "zcash_pir_next", functions.next);
}

std::optional<uint32_t> FindUint32(const base::DictValue& dict,
                                   std::string_view key) {
  // A height is below 2^31 for the next 5,000 years.
  const auto value = dict.FindInt(key);
  return value && base::IsValueInRangeForNumericType<uint32_t>(*value)
             ? std::optional(static_cast<uint32_t>(*value))
             : std::nullopt;
}

std::optional<ZCashPirLookup::Step> ParseStep(const base::DictValue& dict) {
  const auto type = dict.FindStr("type");
  if (!type) {
    return std::nullopt;
  }

  if (*type == "request") {
    const auto url = dict.FindStr("url");
    const auto max_bytes = FindUint32(dict, "maxBytes");
    if (!url || !max_bytes) {
      return std::nullopt;
    }
    ZCashPirLookup::Request request;
    request.url = std::string(*url);
    request.max_bytes = *max_bytes;
    if (const auto body = dict.FindStr("body")) {
      std::string bytes;
      if (!base::HexStringToString(*body, &bytes)) {
        return std::nullopt;
      }
      request.body = std::move(bytes);
    }
    return request;
  }

  const auto height = FindUint32(dict, "height");
  if (!height) {
    if (const auto message = dict.FindStr("message")) {
      DVLOG(1) << "The lookup failed: " << *message;
    }
    return std::nullopt;
  }
  if (*type == "blockHash") {
    return ZCashPirLookup::BlockHash{*height};
  }
  if (*type == "mined") {
    return ZCashPirLookup::Mined{*height};
  }
  if (*type == "notFound") {
    return ZCashPirLookup::NotFound{*height};
  }
  return std::nullopt;
}

class ZCashPirLookupLibrary : public ZCashPirLookup {
 public:
  DISABLE_CFI_DLSYM
  ZCashPirLookupLibrary(const base::FilePath& dir,
                        const std::string& server,
                        const std::string& txid,
                        uint32_t earliest_height)
      : library_(dir.AppendASCII(base::GetNativeLibraryName("zcash_pir"))) {
    if (FindFunctions(library_, functions_)) {
      lookup_ =
          functions_.create(server.c_str(), txid.c_str(), earliest_height);
    } else {
      DVLOG(1) << "The library can't be used: "
               << library_.GetError()->ToString();
    }
  }

  ZCashPirLookupLibrary(const ZCashPirLookupLibrary&) = delete;
  ZCashPirLookupLibrary& operator=(const ZCashPirLookupLibrary&) = delete;

  DISABLE_CFI_DLSYM
  ~ZCashPirLookupLibrary() override {
    if (lookup_) {
      functions_.destroy(lookup_.ExtractAsDangling());
    }
  }

  // ZCashPirLookup:
  DISABLE_CFI_DLSYM
  std::optional<Step> Next(std::optional<std::string> answer) override {
    if (!lookup_) {
      return std::nullopt;
    }
    const auto bytes =
        base::as_byte_span(answer ? *answer : std::string_view());
    char* text =
        functions_.next(lookup_, answer ? bytes.data() : nullptr, bytes.size());
    const auto response =
        base::JSONReader::ReadDict(text ? text : "", base::JSON_PARSE_RFC);
    functions_.free_text(text);
    return response ? ParseStep(*response) : std::nullopt;
  }

 private:
  const base::ScopedNativeLibrary library_;
  Functions functions_;
  // Null if the library can't be used.
  raw_ptr<ZcashPirLookup> lookup_ = nullptr;
};

}  // namespace

base::SequenceBound<ZCashPirLookup> CreateZCashPirLookup(
    const base::FilePath& dir,
    const std::string& server,
    const std::string& txid,
    uint32_t earliest_height) {
  return base::SequenceBound<ZCashPirLookupLibrary>(
      base::ThreadPool::CreateSingleThreadTaskRunner(
          {base::MayBlock(), base::TaskPriority::USER_VISIBLE,
           base::TaskShutdownBehavior::CONTINUE_ON_SHUTDOWN}),
      dir, server, txid, earliest_height);
}

}  // namespace brave_wallet
