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
import type { useDrawingSession } from '@/features/studio/use-drawing-session'
import type { useStudioSimulationModel } from '@/features/studio/use-studio-simulation-model'
import type { useStudioUiState } from '@/features/studio/use-studio-ui-state'
import {
  equivalentWindSpeedFromForce,
  windEnvironmentOf,
  type StudioMission
} from '@/domain/mission-model'
import {
  formatDistance,
  speedToDisplay,
  speedUnit,
  useMeasurementSystem
} from '@/shared/measurement-units'

type FooterUiState = Pick<
  ReturnType<typeof useStudioUiState>,
  'stage' | 'selection' | 'rightOpen'
>
type FooterDrawingState = Pick<
  ReturnType<typeof useDrawingSession>,
  'tool' | 'pending'
>
type FooterSimulationState = Pick<
  ReturnType<typeof useStudioSimulationModel>,
  'plan' | 'sim' | 'totalT' | 'telemetry'
>

interface StudioStatusFooterProps {
  mission: StudioMission
  dirty: boolean
  ui: FooterUiState
  drawing: FooterDrawingState
  simulation: FooterSimulationState
  onAnnounce: (message: string) => void
  onOpenShortcuts: () => void
  onToggleInspector: () => void
}

export default function StudioStatusFooter ({
  mission,
  dirty,
  ui,
  drawing,
  simulation,
  onAnnounce,
  onOpenShortcuts,
  onToggleInspector
}: StudioStatusFooterProps) {
  const unitSystem = useMeasurementSystem()
  const simActive = ui.stage === 'simulation'
  const wind = windEnvironmentOf(mission)
  const windSpeedMS =
    wind.controlBy === 'force'
      ? equivalentWindSpeedFromForce(wind.forceN)
      : wind.speedMS
  const windStatus = wind.enabled
    ? `wind ${speedToDisplay(windSpeedMS, unitSystem)} ${speedUnit(unitSystem)}`
    : 'wind off'
  const statusLine = `${ui.stage === 'design' ? 'Design' : 'Simulation'} · ${
    drawing.tool
  } tool${ui.selection ? ` · selected ${ui.selection.kind}` : ''}${
    drawing.pending.length > 0 ? ` · ${drawing.pending.length} pts` : ''
  } · sim ${simulation.sim.status}${
    simulation.plan
      ? ` · t=${simulation.sim.simT.toFixed(1)}s/${simulation.totalT.toFixed(
          0
        )}s`
      : ''
  }${
    simulation.telemetry && simActive
      ? ` · home ${formatDistance(
          simulation.telemetry.homeDistM,
          unitSystem,
          0
        )} · ${windStatus} · GPS RTK`
      : ''
  }${dirty ? ' · unsaved' : ' · saved'}`

  return (
    <footer
      className=' flex-[0_0_auto] flex items-center justify-between gap-2.5 py-1 px-3 border-t border-t-border bg-card'
      data-testid='ms-status'
    >
      {/* <span
        className="ms-status-line overflow-hidden text-ellipsis whitespace-nowrap"
        data-testid="ms-status-line"
      >
        {statusLine}
      </span> */}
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
