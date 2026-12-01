import NextLink from 'next/link';
import type { ComponentProps } from 'react';

/**
 * next/link with automatic prefetch off by default. Every signed-in page here is dynamic and has no loading
 * boundary (see components/ActionWatchdog.tsx for why), so a viewport prefetch would only make the server render
 * shared layouts in the background for every visible link without making the click faster. Pass prefetch
 * explicitly to opt back in.
 */
export default function Link({ prefetch = false, ...rest }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...rest} />;
}
