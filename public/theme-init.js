(function () {
  try {
    var stored = localStorage.getItem('helpdesk-theme');
    var theme = stored === 'dark' || stored === 'light' ? stored : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    var density = localStorage.getItem('helpdesk-density');
    if (density === 'compact' || density === 'comfortable') {
      document.documentElement.setAttribute('data-density', density);
    }
  } catch {
    // ignore storage errors
  }
})();
