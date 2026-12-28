import Link from 'next/link'

import { Button } from '@/components/ui/button'

/** The address has no screen: an old link, or a screen the member cannot open. */
export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center bg-background px-5 py-10">
      <div className="mx-auto w-full max-w-md space-y-3">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">Page not found</h1>
        <p className="font-semibold">This page is not here</p>
        <p className="text-muted-foreground">The link is old, or you do not have access to it.</p>
        <div className="pt-2">
          <Button asChild>
            <Link href="/home">Go to Home</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
