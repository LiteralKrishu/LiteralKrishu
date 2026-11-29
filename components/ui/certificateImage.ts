/** Local WebP scans produced by scripts/credential-previews.sh. */
export function certificateImage(url: string) {
  const match = url.match(/^https:\/\/(?:drive\.google\.com\/file\/d\/([\w-]+)|unstop\.com\/api\/certificate\/([\da-f-]+))(?:[/?#]|$)/);
  return match ? `/images/credentials/${match[1] ?? match[2]}.webp` : null;
}
