const ADMIN_VERIFICATION_CACHE_PREFIX = 'jci:checkin-display-admin:';
const ADMIN_VERIFICATION_TTL_MS = 12 * 60 * 60 * 1000;

function cacheKey(userId: string): string {
  return `${ADMIN_VERIFICATION_CACHE_PREFIX}${encodeURIComponent(userId)}`;
}

export function rememberAdminVerification(userId: string): void {
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify({ verifiedAt: Date.now() }));
  } catch {
    // Offline display access fails closed if browser storage is unavailable.
  }
}

export function hasRecentAdminVerification(userId: string): boolean {
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    if (!raw) return false;
    const value = JSON.parse(raw) as { verifiedAt?: unknown };
    return typeof value.verifiedAt === 'number'
      && Date.now() - value.verifiedAt >= 0
      && Date.now() - value.verifiedAt <= ADMIN_VERIFICATION_TTL_MS;
  } catch {
    return false;
  }
}
