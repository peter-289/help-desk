export function isSafeRelativePath(path: string): boolean {
  if (!path.startsWith('/')) {
    return false;
  }
  if (path.startsWith('//')) {
    return false;
  }
  if (path.includes('://')) {
    return false;
  }
  return true;
}

export function sanitizeNext(next: string | null): string | null {
  if (!next) {
    return null;
  }
  return isSafeRelativePath(next) ? next : null;
}
