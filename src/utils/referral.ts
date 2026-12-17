const REF_STORAGE_KEY = 'amuley_vendedor_ref';

export function captureReferralFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('ref') || '').trim().toLowerCase().slice(0, 140);
    if (ref) {
      window.sessionStorage.setItem(REF_STORAGE_KEY, ref);
      return ref;
    }
    return window.sessionStorage.getItem(REF_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredReferralEmail(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.sessionStorage.getItem(REF_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function buildSellerReferralLink(email: string): string {
  if (typeof window === 'undefined') return `?ref=${encodeURIComponent(email)}`;
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('ref', email.trim().toLowerCase());
  return url.toString();
}
