/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/privacy/ip_address_request.h"

#include <optional>
#include <string>
#include <string_view>

#include "base/test/bind.h"
#include "base/test/task_environment.h"
#include "base/test/test_future.h"
#include "net/base/isolation_info.h"
#include "net/http/http_status_code.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/weak_wrapper_shared_url_loader_factory.h"
#include "services/network/public/mojom/fetch_api.mojom.h"
#include "services/network/test/test_url_loader_factory.h"
#include "testing/gtest/include/gtest/gtest.h"

namespace brave_wallet {

class IpAddressRequestTest : public testing::Test {
 public:
  std::optional<std::string> RequestIpAddressAndGetAnswer(
      std::string_view response,
      net::HttpStatusCode status = net::HTTP_OK,
      const net::IsolationInfo& isolation_info = net::IsolationInfo()) {
    url_loader_factory_.SetInterceptor(base::BindLambdaForTesting(
        [&](const network::ResourceRequest& request) {
          request_ = request;
          url_loader_factory_.AddResponse(request.url.spec(), response, status);
        }));
    base::test::TestFuture<const std::optional<std::string>&> ip_address;
    RequestIpAddress(*url_loader_factory_.GetSafeWeakWrapper(), isolation_info,
                     ip_address.GetCallback());
    return ip_address.Take();
  }

  const network::ResourceRequest& request() const { return request_; }

 private:
  base::test::TaskEnvironment task_environment_;
  network::TestURLLoaderFactory url_loader_factory_;
  network::ResourceRequest request_;
};

TEST_F(IpAddressRequestTest, ReturnsIpAddress) {
  EXPECT_EQ(RequestIpAddressAndGetAnswer(R"({"IsTor":true,"IP":"192.0.2.1"})"),
            "192.0.2.1");
  EXPECT_EQ(RequestIpAddressAndGetAnswer(R"({"IP":"2001:db8::1"})"),
            "2001:db8::1");
}

TEST_F(IpAddressRequestTest, ReturnsNullForUnexpectedAnswers) {
  constexpr std::string_view kResponses[] = {
      "",
      "192.0.2.1",
      "[]",
      "{}",
      R"({"IP":null})",
      R"({"IP":1})",
      R"({"IP":""})",
      R"({"IP":"192.0.2.256"})",
      R"({"IP":"your wallet is locked"})",
  };
  for (const auto response : kResponses) {
    SCOPED_TRACE(response);
    EXPECT_FALSE(RequestIpAddressAndGetAnswer(response));
  }

  EXPECT_FALSE(RequestIpAddressAndGetAnswer(R"({"IP":"192.0.2.1"})",
                                            net::HTTP_SERVICE_UNAVAILABLE));
}

TEST_F(IpAddressRequestTest, SendsIsolationInfoButNoCookies) {
  const auto isolation_info =
      net::IsolationInfo::CreateTransient(/*nonce=*/std::nullopt);
  RequestIpAddressAndGetAnswer("", net::HTTP_OK, isolation_info);

  EXPECT_EQ(request().credentials_mode, network::mojom::CredentialsMode::kOmit);
  ASSERT_TRUE(request().trusted_params);
  EXPECT_TRUE(request().trusted_params->isolation_info.IsEqualForTesting(
      isolation_info));
}

}  // namespace brave_wallet
