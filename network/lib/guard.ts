/**
 * Destination-URL leak guard. AdsByMoney personal landing pages put the publisher's name in the path
 * (/lp/<vertical>/lp/best-...-<publisher-name>), which visitors would see in the address bar.
 * Returns the owner-name tokens found in the URL (case-insensitive); empty = safe.
 */
export function ownerNameLeak(url: string, tokens: string[]): string[] {
  const hay = decodeURIComponent(url || '').toLowerCase();
  return tokens.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 3 && hay.includes(t));
}

export function looksLikePersonalLandingPage(url: string): boolean {
  return /\/lp\/[^/]+\/lp\//i.test(url || '');
}

export const OPAQUE_LINK_HINT = 'Use the opaque tracking link from AdsByMoney (secure.money.com/pr/<token>) instead of a personal /lp/ landing page. It does not show your name.';
