export function isCheckoutExit(url: string, callbackUrl: string, closeUrl: string) {
  const address = (value: string) => value.split(/[?#]/, 1)[0];
  const target = address(url);
  return target === address(callbackUrl) || target === address(closeUrl);
}
