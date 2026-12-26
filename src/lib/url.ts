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
  if (path.includes('\\')) {
    return false;
  }
  for (let i = 0; i < path.length; ) {
    const code = path.codePointAt(i);
    if (code === undefined || code <= 0x1F || code === 0x7F) {
      return false;
    }
    i += code <= 0xFFFF ? 1 : 2;
  }
  const lowered = path.toLowerCase();
  if (lowered.startsWith('/%2f') || lowered.startsWith('/%5c')) {
    return false;
  }
  return true;
}

export function sanitizeNext(next: string | null): string | null {
  if (!next || next.length > 2048) {
    return null;
  }
  return isSafeRelativePath(next) ? next : null;
}
