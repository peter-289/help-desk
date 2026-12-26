export function useConfirm() {
  return function confirm(message, _options) {
    return new Promise(function (resolve) {
      let confirmed = window.confirm(message);
      if (confirmed) {
        resolve(true);
      } else {
        resolve(false);
      }
    });
  };
}
