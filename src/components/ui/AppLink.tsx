import Link from 'next/link';
import React from 'react';

type AppLinkProps = React.ComponentProps<typeof Link>;

/**
 * Shared Link wrapper that defaults `prefetch` to `false` so tables and lists
 * of dynamic routes do not flood Vercel / MongoDB with background RSC fetches.
 */
export function AppLink({ prefetch = false, ...props }: AppLinkProps) {
  return <Link prefetch={prefetch} {...props} />;
}
