import { useMemo, useState } from 'react'
import { ArrowCircleUpIcon } from '@phosphor-icons/react'
import { Separator } from 'skytrack-ui/separator'
import { Button } from 'skytrack-ui/button'
import { Alert, AlertDescription, AlertTitle } from 'skytrack-ui/alert'
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle
} from 'skytrack-ui/empty'
import { Search } from 'skytrack-ui/search'
import { Tabs, TabsList, TabsTab } from 'skytrack-ui/tabs'
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue
} from 'skytrack-ui/meter'
import type { WorkspaceWorldRecord } from '../database/workspace-resources-store'
import type { WorldRouteView } from '../router'
import { LibraryEmptyThumbnail } from '@/features/library/cards/library-empty-thumbnail'
import {
  SHARED_WORKSPACE_WORLDS,
  buildWorldFallbackSdfDownload,
  computeWorkspaceWorldStorage,
  duplicateSharedWorldRecord,
  formatWorldBytes,
  resolveWorldDetails,
  worldsForLibraryTab
} from '../database/world-management-store'
import { WorldImportDialog } from './world-import-dialog'
import { WorldLibraryCard } from './world-library-card'
import { WorldReconstructDialog } from './world-reconstruct-dialog'
import { WorldReconstructProgressPage } from './world-reconstruct-progress-page'
import { WorldDetailPage } from './world-detail-page'
import { WorldEditPage } from './world-edit-page'
import { WorldLibraryPageHeader } from './world-library-page-header'
import {
  DEV_SCENARIO_IDS,
  useDevRouteScenarioEnabled,
  useDevScenarioEnabled
} from '@/shared/dev-scenario-state'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogPortal,
  AlertDialogTitle
} from 'skytrack-ui/alert-dialog'
import { loadWorldGlbAssetBlob } from '../database/world-glb-assets'

type Navigate = (
  section: 'worlds',
  projectId: null,
  droneEditor?: undefined,
  worldView?: WorldRouteView
) => void
export function WorldsRoutePage ({
  worldView,
  workspaceName,
  workspaceId,
  currentUserName,
  worlds,
  persistWorld,
  removeWorld,
  onAnnounce,
  onNavigate
}: {
  worldView?: WorldRouteView | null
  workspaceName: string
  workspaceId: string
  currentUserName: string
  worlds: WorkspaceWorldRecord[]
  persistWorld: (
    world: WorkspaceWorldRecord,
    mode: 'create' | 'edit'
  ) => boolean
  removeWorld: (id: string) => void
  onAnnounce: (message: string) => void
  onNavigate: Navigate
}) {
  const [tab, setTab] = useState<'mine' | 'shared'>('mine')
  const [query, setQuery] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [reconstructOpen, setReconstructOpen] = useState(false)
  const [selectedRevision, setSelectedRevision] = useState<number | undefined>()
  const [cancelWorld, setCancelWorld] = useState<WorkspaceWorldRecord | null>(
    null
  )
  const libraryEmptyStateEnabled = useDevScenarioEnabled(
    DEV_SCENARIO_IDS.libraryEmptyState
  )
  const badSpawn = useDevRouteScenarioEnabled('world-edit-bad-spawn')
  const sharedWorlds = libraryEmptyStateEnabled
    ? []
    : worldsForLibraryTab(worlds, 'shared')
  const activeWorld = worldView
    ? worlds.find(world => world.id === worldView.worldId) ??
      SHARED_WORKSPACE_WORLDS.find(world => world.id === worldView.worldId) ??
      null
    : null
  const normalized = worlds.map(resolveWorldDetails)
  const list = libraryEmptyStateEnabled ? [] : worldsForLibraryTab(worlds, tab)
  const filtered = useMemo(
    () =>
      list.filter(world =>
        `${world.name} ${world.worldCode}`
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      ),
    [list, query]
  )
  const storage = computeWorkspaceWorldStorage(worlds)
  const routeTo = (id: string, mode: WorldRouteView['mode']) =>
    onNavigate('worlds', null, undefined, {
      mode,
      worldId: id
    } as WorldRouteView)
  const update = (world: WorkspaceWorldRecord) =>
    persistWorld({ ...world, updatedAt: new Date().toISOString() }, 'edit')
  const exportWorld = async (world: WorkspaceWorldRecord) => {
    const assetBlob = world.glbAssetId
      ? await loadWorldGlbAssetBlob(world.glbAssetId, 'model').catch(() => null)
      : null
    const fallback = assetBlob ? null : buildWorldFallbackSdfDownload(world)
    const url = URL.createObjectURL(assetBlob ?? fallback!.blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = assetBlob
      ? world.glbFileName ?? 'world.glb'
      : fallback!.filename
    anchor.click()
    URL.revokeObjectURL(url)
  }
  if (worldView?.mode === 'reconstruct' && activeWorld)
    return (
      <WorldReconstructProgressPage
        world={activeWorld}
        onSave={update}
        onNavigate={mode =>
          mode === 'library'
            ? onNavigate('worlds', null)
            : routeTo(activeWorld.id, mode)
        }
      />
    )
  if (worldView?.mode === 'detail' && activeWorld)
    return (
      <WorldDetailPage
        world={activeWorld}
        worlds={worlds}
        shared={
          tab === 'shared' || !worlds.some(world => world.id === activeWorld.id)
        }
        persist={update}
        onNavigate={mode => {
          if (mode === 'library') onNavigate('worlds', null)
          else {
            setSelectedRevision(undefined)
            routeTo(activeWorld.id, 'edit')
          }
        }}
        onOpenRevision={revision => {
          setSelectedRevision(revision)
          routeTo(activeWorld.id, 'edit')
        }}
        onDuplicate={() => {
          const copy = duplicateSharedWorldRecord(
            activeWorld,
            workspaceId,
            currentUserName,
            `world-${crypto.randomUUID()}`
          )
          if (persistWorld(copy, 'create')) routeTo(copy.id, 'detail')
        }}
      />
    )
  if (worldView?.mode === 'edit' && activeWorld)
    return (
      <WorldEditPage
        world={activeWorld}
        key={`${activeWorld.id}:${selectedRevision ?? 'active'}`}
        persist={next => persistWorld(next, 'edit')}
        initialStep={worldView.step}
        revision={selectedRevision}
        badSpawn={badSpawn}
        onNavigate={mode =>
          mode === 'library'
            ? onNavigate('worlds', null)
            : routeTo(activeWorld.id, 'detail')
        }
      />
    )
  const running = worlds.filter(
    world => world.reconstructionJob?.status === 'running'
  )
  return (
    <div
      className='flex flex-col gap-4'
      aria-label={`${workspaceName} World Library`}
    >
      <div className='sticky top-0 z-20 flex flex-col gap-0 bg-background'>
        <Tabs
          className='w-full max-w-none gap-0'
          value={tab}
          onValueChange={value => setTab(value as 'mine' | 'shared')}
        >
          <WorldLibraryPageHeader
            onReconstruct={() => setReconstructOpen(true)}
            onImport={() => setImportOpen(true)}
          >
            <TabsList aria-label='World ownership' className='border-b-0'>
              <TabsTab value='mine'>My worlds ({normalized.length})</TabsTab>
              <TabsTab value='shared'>Shared ({sharedWorlds.length})</TabsTab>
            </TabsList>
          </WorldLibraryPageHeader>
        </Tabs>
        {tab === 'mine' ? (
          <section
            className='flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-b-border bg-card px-6 py-4'
            aria-label='World storage'
          >
            {/* <div>
          <strong>Local storage</strong>
          <p className="m-0 text-sm text-muted-foreground">
            {formatWorldBytes(storage.localBytes)} on this computer
          </p>
        </div> */}
            <Meter
              className='min-w-0 flex-1 basis-64'
              value={storage.cloudPercent}
              aria-valuetext={`${formatWorldBytes(
                storage.cloudBytes
              )} of 10 GB used`}
            >
              <MeterLabel>Cloud storage</MeterLabel>
              <MeterValue>
                {() => `${formatWorldBytes(storage.cloudBytes)} of 10 GB used`}
              </MeterValue>
              <MeterTrack>
                <MeterIndicator />
              </MeterTrack>
            </Meter>
            <Separator
              orientation='vertical'
              className='mx-0.5 h-auto self-stretch'
            />
            <Button variant='outline' size='sm' className='shrink-0'>
              <ArrowCircleUpIcon />
              Upgrade
            </Button>
          </section>
        ) : null}
      </div>
      <div className='mx-6'>
        <Search
          value={query}
          onValueChange={setQuery}
          placeholder='Search worlds'
          aria-label='Search worlds'
          className='w-full min-w-0 md:max-w-70'
        />
      </div>
      {running.length ? (
        <Alert className='mx-6'>
          <AlertTitle>World reconstruction in progress</AlertTitle>
          <AlertDescription>
            {running.map(world => world.name).join(', ')}{' '}
            {running.length === 1 ? 'is' : 'are'} processing in SkyTrack Cloud.
          </AlertDescription>
        </Alert>
      ) : null}
      {filtered.length ? (
        <div className='mx-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4'>
          {filtered.map(world => (
            <WorldLibraryCard
              key={world.id}
              world={world}
              shared={tab === 'shared'}
              onOpen={() => routeTo(world.id, 'detail')}
              onEdit={() => (
                setSelectedRevision(undefined), routeTo(world.id, 'edit')
              )}
              onDelete={() => removeWorld(world.id)}
              onSync={() => {
                onAnnounce(`${world.name} opened for cloud sync.`)
                routeTo(world.id, 'detail')
              }}
              onShare={() => {
                if (
                  update({
                    ...world,
                    sharedToWorkspace: true,
                    syncStatus: 'synced'
                  })
                )
                  onAnnounce(`${world.name} shared to ${workspaceName}.`)
              }}
              onExport={() => void exportWorld(world)}
              onDuplicate={() => {
                const copy = duplicateSharedWorldRecord(
                  world,
                  workspaceId,
                  currentUserName,
                  `world-${crypto.randomUUID()}`
                )
                persistWorld(copy, 'create')
                onAnnounce(`${copy.name} added to My Worlds.`)
                setTab('mine')
              }}
              onProgress={() => routeTo(world.id, 'reconstruct')}
              onRetry={() =>
                update({
                  ...world,
                  reconstructionJob: world.reconstructionJob
                    ? {
                        ...world.reconstructionJob,
                        status: 'running',
                        overallProgress: 0,
                        errorMessage: undefined,
                        stages: world.reconstructionJob.stages.map(
                          (stage, index) => ({
                            ...stage,
                            progress: 0,
                            status: index === 0 ? 'running' : 'pending'
                          })
                        )
                      }
                    : undefined
                })
              }
              onCancel={() => setCancelWorld(world)}
            />
          ))}
        </div>
      ) : (
        <Empty className='mx-6'>
          <EmptyMedia className='w-full max-w-[400px] bg-transparent p-0'>
            <LibraryEmptyThumbnail kind='world' transparentBackground />
          </EmptyMedia>
          <EmptyTitle>
            {query
              ? 'No matching worlds'
              : tab === 'mine'
              ? 'No worlds yet'
              : 'No shared worlds'}
          </EmptyTitle>
          <EmptyDescription>
            {query
              ? 'Try a different name or world code.'
              : 'Import a GLB or reconstruct a 3D World to get started.'}
          </EmptyDescription>
        </Empty>
      )}
      <WorldImportDialog
        open={importOpen}
        workspaceId={workspaceId}
        persistWorld={persistWorld}
        onClose={() => setImportOpen(false)}
      />
      <WorldReconstructDialog
        open={reconstructOpen}
        workspaceId={workspaceId}
        persistWorld={persistWorld}
        onClose={() => setReconstructOpen(false)}
        onNavigate={path => {
          const id = path.split('/')[2]
          routeTo(id, 'reconstruct')
        }}
      />
      <AlertDialog
        open={cancelWorld !== null}
        onOpenChange={open => {
          if (!open) setCancelWorld(null)
        }}
      >
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup aria-label='Cancel reconstruction'>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel reconstruction?</AlertDialogTitle>
              <AlertDialogDescription>
                This will stop processing for {cancelWorld?.name}.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant='outline' onClick={() => setCancelWorld(null)}>
                Keep running
              </Button>
              <Button
                variant='destructive'
                onClick={() => {
                  if (cancelWorld?.reconstructionJob)
                    update({
                      ...cancelWorld,
                      reconstructionJob: {
                        ...cancelWorld.reconstructionJob,
                        status: 'failed',
                        errorMessage: 'Reconstruction cancelled.'
                      }
                    })
                  setCancelWorld(null)
                }}
              >
                Cancel reconstruction
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </div>
  )
}
