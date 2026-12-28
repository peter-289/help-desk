export function useConfirm() {
  return function confirm(message: string, _options?: unknown): Promise<boolean> {
    return Promise.resolve(window.confirm(message));
  };
}
