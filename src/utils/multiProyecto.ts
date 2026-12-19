import type { ProjectSummary } from '../types/parcela';

export const OFFLINE_CACHE_KEY_PREFIX = 'amuley_offline_cache_';

export function slugifyProjectName(raw: string): string {
  const normalized = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return normalized;
}

export function validateProjectSlug(slug: string): boolean {
  const s = String(slug || '').trim();
  if (s.length < 2 || s.length > 48) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
}

export function normalizeDomainHost(raw: string): string {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  s = s.replace(/^https?:\/\//i, '');
  s = s.split('/')[0].split('?')[0].split('#')[0];
  s = s.replace(/:\d+$/, '').trim();
  if (!s) return '';
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(s)) {
    return '';
  }
  return s.slice(0, 120);
}

export function isValidDomainHostOrEmpty(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return true;
  return normalizeDomainHost(trimmed).length > 0;
}

export function sanitizeProjectFilename(raw: string, fallback = 'archivo'): string {
  const base = String(raw || fallback)
    .split(/[\\/]/)
    .pop() || fallback;
  const cleaned = base
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^_+/, '')
    .slice(0, 120);
  return cleaned || fallback;
}

export type ProjectR2Category = 'plano' | 'legales' | 'avances' | 'ia' | 'media';

export function buildProjectR2Key(
  proyectoId: number | string | null | undefined,
  category: ProjectR2Category,
  filename = ''
): string {
  const idNum = Number(proyectoId);
  const safeId = Number.isInteger(idNum) && idNum > 0 ? idNum : 1;
  if (category === 'plano') {
    return `proyectos/${safeId}/plano.geojson`;
  }
  const safeFile = sanitizeProjectFilename(filename, 'media.bin');
  if (category === 'legales') {
    return `proyectos/${safeId}/legales/${safeFile}`;
  }
  if (category === 'avances') {
    return `proyectos/${safeId}/media/avances/${safeFile}`;
  }
  if (category === 'ia') {
    return `proyectos/${safeId}/media/ia/${safeFile}`;
  }
  return `proyectos/${safeId}/media/${safeFile}`;
}

export function resolveProjectOfflineCacheKey(
  proyectoId?: number | string | null
): string {
  const idNum = Number(proyectoId);
  const safeId = Number.isInteger(idNum) && idNum > 0 ? idNum : 1;
  return `${OFFLINE_CACHE_KEY_PREFIX}${safeId}`;
}

export function shouldShowPublicProjectSwitcher(
  proyectos?: ProjectSummary[] | null
): boolean {
  if (!Array.isArray(proyectos)) return false;
  return proyectos.filter((p) => p && p.activo !== false).length > 1;
}

export function canCreateProjectsForRole(rol?: string | null): boolean {
  return String(rol || '').trim().toLowerCase() === 'admin';
}
