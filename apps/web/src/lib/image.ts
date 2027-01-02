/** Local branded placeholder shown when a remote image fails to load. */
export const PLACEHOLDER_IMAGE = '/placeholder.svg';

/**
 * Svelte attachment for remote images. Sends no referrer (some CDNs
 * hotlink-protect or rate-limit referrered requests) and swaps to the local
 * branded placeholder on error, so a failed image never renders broken with
 * visible alt text. Alt text itself is hidden visually via the global `img`
 * rule in app.css. Usage: `<img ... {@attach imgFallback} />`.
 */
export function imgFallback(node: HTMLImageElement): () => void {
  node.setAttribute('referrerpolicy', 'no-referrer');
  const usePlaceholder = () => {
    if (node.src.endsWith(PLACEHOLDER_IMAGE)) return;
    node.src = PLACEHOLDER_IMAGE;
  };
  node.addEventListener('error', usePlaceholder);
  // The image may already have failed before the attachment ran (cached error).
  if (node.src && node.complete && node.naturalWidth === 0) usePlaceholder();
  return () => node.removeEventListener('error', usePlaceholder);
}
