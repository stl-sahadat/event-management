// Module: CSRF Utilities
// Purpose: Helper for Double-Submit Cookie CSRF protection in client-side Next.js applications
// Key Features: Reads admin_csrf_token cookie for inclusion in state-changing mutation headers

export function getCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)admin_csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}
