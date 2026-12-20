const REVEAL_SCROLL_THRESHOLD_DP = 6;

let hasRevealedInSession = false;
const listeners = new Set<(visible: boolean) => void>();

export function getErpFabVisible(): boolean {
  return hasRevealedInSession;
}

export function notifyErpScroll(scrollY: number): void {
  if (hasRevealedInSession || scrollY < REVEAL_SCROLL_THRESHOLD_DP) return;
  hasRevealedInSession = true;
  listeners.forEach((fn) => fn(true));
}

export function resetErpFabVisibility(): void {
  if (!hasRevealedInSession) return;
  hasRevealedInSession = false;
  listeners.forEach((fn) => fn(false));
}

export function subscribeErpFabVisibility(listener: (visible: boolean) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
