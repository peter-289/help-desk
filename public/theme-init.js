(function () {
  try {
    var stored = localStorage.getItem('helpdesk-theme');
    var theme = stored === 'dark' || stored === 'light' ? stored : 'system';
    var resolved = theme;
    if (theme === 'system') {
      resolved =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    }
    document.documentElement.setAttribute('data-theme', resolved);
    var density = localStorage.getItem('helpdesk-density');
    document.documentElement.setAttribute(
      'data-density',
      density === 'compact' ? 'compact' : 'comfortable',
    );
  } catch {
    // ignore storage errors
  }
})();
