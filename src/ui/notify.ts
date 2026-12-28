let notificationIdCounter = 0;

export interface NotifyOptions {
  timeout?: number | undefined;
  onUndo?: (() => void) | undefined;
}

type Tone = 'success' | 'info' | 'warning' | 'error' | 'loading' | 'undo';

const toneClasses: Record<Tone, string> = {
  success: 'bg-success-bg text-success-fg border-success-border',
  info: 'bg-info-bg text-info-fg border-info-border',
  warning: 'bg-warning-bg text-warning-fg border-warning-border',
  error: 'bg-danger-bg text-danger-fg border-danger-border',
  loading: 'bg-subtle text-primary border-default',
  undo: 'bg-warning-bg text-warning-fg border-warning-border',
};

function addNotification(tone: Tone, message: string, options?: NotifyOptions): number {
  const id = ++notificationIdCounter;
  if (typeof document === 'undefined') {
    return id;
  }

  let container = document.getElementById('helpdesk-notifications');
  if (!container) {
    container = document.createElement('div');
    container.id = 'helpdesk-notifications';
    container.setAttribute('aria-live', 'polite');
    container.className =
      'fixed bottom-6 left-1/2 z-[var(--z-popover)] flex -translate-x-1/2 flex-col gap-2';
    document.body.appendChild(container);
  }

  const notification = document.createElement('div');
  notification.id = `helpdesk-notif-${id}`;
  notification.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  notification.className = `flex max-w-xs items-center gap-2 rounded-md border px-3 py-2 text-sm ${toneClasses[tone]}`;

  const text = document.createElement('span');
  text.className = 'flex-1';
  text.textContent = message;
  notification.appendChild(text);

  if (options?.onUndo) {
    const undoButton = document.createElement('button');
    undoButton.type = 'button';
    undoButton.className =
      'rounded-sm px-2 py-0.5 text-xs font-medium text-secondary hover:bg-subtle';
    undoButton.textContent = 'Undo';
    undoButton.addEventListener('click', () => {
      options.onUndo?.();
      notification.remove();
    });
    notification.appendChild(undoButton);
  }

  container.appendChild(notification);

  const duration = options?.timeout ?? 5000;
  if (duration > 0) {
    window.setTimeout(() => {
      notification.remove();
    }, duration);
  }

  return id;
}

/** Singleton toast notification helper. */
export const notify = {
  success(message: string, options?: NotifyOptions): number {
    return addNotification('success', message, options);
  },
  info(message: string, options?: NotifyOptions): number {
    return addNotification('info', message, options);
  },
  warning(message: string, options?: NotifyOptions): number {
    return addNotification('warning', message, options);
  },
  error(message: string, options?: NotifyOptions): number {
    return addNotification('error', message, options);
  },
  undo(message: string, options?: NotifyOptions): number {
    return addNotification('undo', message, options);
  },
  loading(message: string, options?: NotifyOptions): number {
    return addNotification('loading', message, options);
  },
  remove(id: number): void {
    if (typeof document === 'undefined') {
      return;
    }
    document.getElementById(`helpdesk-notif-${id}`)?.remove();
  },
  promise<T>(
    promise: Promise<T>,
    messages: { successMessage?: string; errorMessage?: string; timeout?: number },
  ): Promise<T> {
    return promise
      .then((data) => {
        if (messages.successMessage) {
          notify.success(messages.successMessage, { timeout: messages.timeout });
        }
        return data;
      })
      .catch((error: unknown) => {
        if (messages.errorMessage) {
          notify.error(messages.errorMessage, { timeout: messages.timeout });
        }
        throw error;
      });
  },
};
