import { ArrowLeftIcon } from '@phosphor-icons/react'
import { Button } from 'skytrack-ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyMedia
} from 'skytrack-ui/empty'
import { LibraryEmptyStateThumbnail } from '@/ui/components/library-empty-state-thumbnail'

export default function NotFoundPage ({
  pathname,
  onGoHome
}: {
  pathname: string
  onGoHome: () => void
}) {
  return (
    <main
      className='ms-root grid min-h-dvh place-items-center bg-background px-6 py-12 text-foreground'
      aria-labelledby='ms-not-found-title'
      data-testid='ms-not-found-page'
    >
      <Empty className='min-h-[60vh] w-full' aria-label='Page not found'>
        <EmptyMedia className='w-full max-w-[600px] bg-transparent p-0'>
          <LibraryEmptyStateThumbnail kind='robot' />
        </EmptyMedia>
        <div className='h4'>
          Page not found
        </div>
        <EmptyDescription>
          We couldn’t find{' '}
          <span className='font-medium text-foreground'>{pathname}</span>.{' '}
          <br /> The address may be outdated or incorrect.
        </EmptyDescription>
        <Button onClick={onGoHome}>
          <ArrowLeftIcon aria-hidden='true' />
          Go to Home
        </Button>
      </Empty>
    </main>
  )
}
