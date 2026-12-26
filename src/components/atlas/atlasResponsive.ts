export type AtlasLayoutProfile = 'mobile' | 'tablet' | 'laptop' | 'desktop' | 'wide';

export function getAtlasLayoutProfile(width: number): AtlasLayoutProfile {
  if (!Number.isFinite(width) || width < 600) return 'mobile';
  if (width < 900) return 'tablet';
  if (width < 1440) return 'laptop';
  if (width < 1920) return 'desktop';
  return 'wide';
}

export function isAtlasDesktop(width: number): boolean {
  return Number.isFinite(width) && width >= 1024;
}
