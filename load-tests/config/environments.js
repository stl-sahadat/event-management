// Environment configuration for k6 load test scenarios
export const CONFIG = {
  API_URL: __ENV.API_URL || "http://localhost:3001",
  WEB_URL: __ENV.WEB_URL || "http://localhost:3000",
  DEFAULT_HEADERS: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  ADMIN_AUTH_HEADER: {
    Authorization: `Bearer ${__ENV.ADMIN_TOKEN || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJlYTQ3NDMwZS01MjcyLTRjNjUtOWI0MC1mNmQ0NWM4ODU5OGYiLCJlbWFpbCI6ImFkbWluQGFzc3VubmFoLm9yZyIsInVzZXJuYW1lIjoiYWRtaW5AYXNzdW5uYWgub3JnIiwicm9sZSI6InN1cGVyX2FkbWluIiwicGVybWlzc2lvbnMiOlsiKiJdLCJpYXQiOjE3OTU0MDc5ODQsImV4cCI6MTc5NTQ5NDM4NH0.JwvC7GbQ8od6tFyV_T0rFD1JdKiRyk_P4zvtNENDPN4"}`,
    "Content-Type": "application/json",
  },
  TARGETS: {
    PUBLIC_TTFB_MS: 600,
    PORTAL_ACTION_MS: 1000,
    AVAILABILITY_PCT: 99.5,
  },
};
