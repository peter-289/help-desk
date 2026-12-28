export function formatUnreadBadge(unreadCount: number): string {
  if (unreadCount <= 0) {
    return '0';
  }
  return unreadCount > 9 ? '9+' : String(unreadCount);
}
