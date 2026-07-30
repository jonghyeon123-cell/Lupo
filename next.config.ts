import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */

  devIndicators: false,

  // 모의 테스트가 쓰는 Piston 런타임 목록 조회용. Piston 은 CORS 헤더를 주지
  // 않아 브라우저에서 localhost:2000 을 직접 fetch 하면 막힌다. 같은 출처로
  // 감싸 우회한다. (WebSocket 은 CORS 대상이 아니라 직접 붙는다.)
  async rewrites() {
    return [
      {
        source: "/piston/:path*",
        destination: "http://localhost:2000/api/v2/:path*",
      },
    ];
  },
};

export default nextConfig;
