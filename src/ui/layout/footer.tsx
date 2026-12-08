import {
  DiscordLogoIcon,
  GithubLogoIcon,
  KeyboardIcon,
  MouseLeftClickIcon,
  MouseRightClickIcon,
  MouseScrollIcon,
  SidebarIcon
} from '@phosphor-icons/react'
import { Button } from 'skytrack-ui/button'
import type { useStudioUiState } from '@/features/studio/use-studio-ui-state'

type FooterUiState = Pick<
  ReturnType<typeof useStudioUiState>,
  'stage' | 'selection' | 'rightOpen'
>
interface StudioStatusFooterProps {
  ui: FooterUiState
  onAnnounce: (message: string) => void
  onOpenShortcuts: () => void
  onToggleInspector: () => void
}

export default function StudioStatusFooter ({
  ui,
  onAnnounce,
  onOpenShortcuts,
  onToggleInspector
}: StudioStatusFooterProps) {
  return (
    <footer
      className=' flex-[0_0_auto] flex items-center justify-between gap-2.5 py-1 px-3 border-t border-t-border bg-card'
      data-testid='ms-status'
    >
      <div className='flex min-w-0 items-center gap-3'>
        <Button
          size='sm'
          variant='ghost'
          onClick={onToggleInspector}
          aria-label='Toggle inspector panel'
        >
          <SidebarIcon
            aria-hidden='true'
            className='rotate-180'
            weight={ui.rightOpen ? 'fill' : 'regular'}
          />{' '}
          {ui.rightOpen ? 'Hide panel (\\)' : 'Show panel (\\)'}
        </Button>
        <Button
          size='sm'
          variant='ghost'
          onClick={onOpenShortcuts}
          aria-label='Keyboard shortcuts'
        >
          <KeyboardIcon aria-hidden='true' /> Keyboard Shortcuts
        </Button>
        <div
          className='hidden items-center gap-3 border-l border-border pl-3 sm:flex text-muted-foreground'
          aria-label='Canvas gestures'
        >
          <span className='inline-flex items-center gap-1.5 whitespace-nowrap'>
            <MouseLeftClickIcon
              aria-hidden='true'
              className='size-4'
              weight='fill'
            />{' '}
            Rotate
          </span>
          <span className='inline-flex items-center gap-1.5 whitespace-nowrap'>
            <MouseScrollIcon aria-hidden='true' className='size-4' /> Zoom
          </span>
          <span className='inline-flex items-center gap-1.5 whitespace-nowrap'>
            <MouseRightClickIcon
              aria-hidden='true'
              className='size-4'
              weight='fill'
            />{' '}
            Pan
          </span>
        </div>
      </div>
      <div
        className='flex flex-[0_0_auto] items-center gap-1'
        data-testid='ms-status-actions'
      >
        <Button
          size='icon-sm'
          variant='ghost'
          aria-label='Discord community'
          title='Join Discord'
          onClick={() => onAnnounce('Discord community')}
        >
          <DiscordLogoIcon aria-hidden='true' className='size-4' />
        </Button>
        <Button
          size='icon-sm'
          variant='ghost'
          aria-label='GitHub repository'
          title='GitHub repository'
          render={
            <a
              href='https://github.com/tgt95/skytrack-app-prototype'
              target='_blank'
              rel='noreferrer'
            />
          }
        >
          <GithubLogoIcon aria-hidden='true' className='size-4' />
        </Button>
        <span
          className='mx-1 h-5 shrink-0 border-l border-border'
          aria-hidden='true'
        />
        <span
          className='inline-flex shrink-0 items-center text-muted-foreground whitespace-nowrap'
          aria-label='App version'
        >
          v1.2.59
        </span>
      </div>
    </footer>
  )
}
