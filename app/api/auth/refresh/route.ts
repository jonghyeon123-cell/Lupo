import { createRefreshAuthRouter } from "@insforge/sdk/ssr";

// 브라우저 클라이언트가 access token 을 갱신하는 엔드포인트.
export const { POST } = createRefreshAuthRouter();
