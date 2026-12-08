import {
  Fragment,
  useRef,
  useState,
  type FormEvent,
  type ReactNode
} from 'react'
import { flushSync } from 'react-dom'
import { GearIcon, PlusIcon } from '@phosphor-icons/react'
import { Button } from 'skytrack-ui/button'
import {
  Dialog,
  DialogBackdrop,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogPortal,
  DialogTitle,
  DialogTrigger
} from 'skytrack-ui/dialog'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPortal,
  AlertDialogPopup,
  AlertDialogTitle
} from 'skytrack-ui/alert-dialog'
import { FieldControl, FieldLabel, FieldRoot } from 'skytrack-ui/field'
import { Input } from 'skytrack-ui/input'
import {
  Menu,
  MenuItem,
  MenuPortal,
  MenuPopup,
  MenuPositioner,
  MenuSeparator,
  MenuTrigger
} from 'skytrack-ui/menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarGroupLabel,
  SidebarMenuItem
} from 'skytrack-ui/sidebar'
import { Badge } from 'skytrack-ui/badge'
import { Separator } from 'skytrack-ui/separator'
import { SkyTooltip } from '@/ui/components/sky-tooltip'
import {
  createWorkspace,
  isSeedWorkspace,
  updateWorkspaceName,
  WORKSPACES
} from './workspace-data.ts'
import { deleteWorkspace } from './delete-workspace'
import type { WorkspaceDefinition } from './workspace-data.ts'

export function LibraryWorkspaceSwitcher ({
  activeWorkspace,
  onSwitchWorkspace,
  onAnnounce,
  children
}: {
  activeWorkspace: WorkspaceDefinition
  onSwitchWorkspace: (id: string, animateRoute?: boolean) => void
  onAnnounce: (message: string) => void
  children: ReactNode
}) {
  const switcherRef = useRef<HTMLDivElement>(null)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [workspaceName, setWorkspaceName] = useState('')
  const [createWorkspaceError, setCreateWorkspaceError] = useState<
    string | null
  >(null)
  const [editingWorkspace, setEditingWorkspace] =
    useState<WorkspaceDefinition | null>(null)
  const [editingWorkspaceName, setEditingWorkspaceName] = useState('')
  const [editWorkspaceError, setEditWorkspaceError] = useState<string | null>(
    null
  )
  const [workspaceToDelete, setWorkspaceToDelete] =
    useState<WorkspaceDefinition | null>(null)
  const [openSettingsWorkspaceId, setOpenSettingsWorkspaceId] = useState<
    string | null
  >(null)
  const [hoveredWorkspaceId, setHoveredWorkspaceId] = useState<string | null>(
    null
  )
  const [focusedWorkspaceId, setFocusedWorkspaceId] = useState<string | null>(
    null
  )
  const [deleteWorkspaceError, setDeleteWorkspaceError] = useState<
    string | null
  >(null)
  const [isDeletingWorkspace, setIsDeletingWorkspace] = useState(false)
  const [, setWorkspaceRevision] = useState(0)

  const switchWorkspace = (id: string) => {
    const updateWorkspace = () => onSwitchWorkspace(id, false)
    const element = switcherRef.current as
      | (HTMLDivElement & {
          startViewTransition?: (callback: () => void) => ViewTransition
        })
      | null
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    if (
      !element ||
      prefersReducedMotion ||
      typeof element.startViewTransition !== 'function'
    ) {
      updateWorkspace()
      return
    }

    const transition = element.startViewTransition(() =>
      flushSync(updateWorkspace)
    )
    void transition.ready.catch(() => {})
    void transition.finished.catch(() => {})
  }

  const submitWorkspace = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!workspaceName.trim()) return

    try {
      const workspace = createWorkspace(workspaceName)
      setCreateDialogOpen(false)
      setWorkspaceName('')
      setCreateWorkspaceError(null)
      switchWorkspace(workspace.id)
    } catch (error) {
      setCreateWorkspaceError(
        error instanceof Error
          ? error.message
          : 'Workspace could not be saved. Try again.'
      )
    }
  }

  const submitWorkspaceEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingWorkspace || !editingWorkspaceName.trim()) return

    try {
      const updated = updateWorkspaceName(
        editingWorkspace.id,
        editingWorkspaceName
      )
      setWorkspaceRevision(revision => revision + 1)
      setEditingWorkspace(null)
      setEditWorkspaceError(null)
      if (updated.id === activeWorkspace.id) {
        onSwitchWorkspace(updated.id, false)
      }
      onAnnounce(`${editingWorkspace.name} renamed to ${updated.name}.`)
    } catch (error) {
      setEditWorkspaceError(
        error instanceof Error
          ? error.message
          : 'Workspace name could not be saved. Try again.'
      )
    }
  }

  const confirmWorkspaceDelete = async () => {
    if (!workspaceToDelete) return

    setIsDeletingWorkspace(true)
    try {
      const { deletedWorkspace, nextWorkspace } = await deleteWorkspace(
        workspaceToDelete.id
      )
      setWorkspaceRevision(revision => revision + 1)
      setWorkspaceToDelete(null)
      setDeleteWorkspaceError(null)
      if (deletedWorkspace.id === activeWorkspace.id) {
        switchWorkspace(nextWorkspace.id)
      } else {
        onAnnounce(`${deletedWorkspace.name} deleted.`)
      }
    } catch (error) {
      setDeleteWorkspaceError(
        error instanceof Error
          ? error.message
          : 'Workspace could not be deleted. Try again.'
      )
    } finally {
      setIsDeletingWorkspace(false)
    }
  }

  return (
    <>
      <Dialog
        open={createDialogOpen}
        onOpenChange={open => {
          setCreateDialogOpen(open)
          if (!open) {
            setWorkspaceName('')
            setCreateWorkspaceError(null)
          }
        }}
      >
        <div
          className='ms-lib-workspace-list min-w-0 px-0.5'
          data-testid='ms-lib-workspace-head'
        >
          <SidebarGroupLabel
            className='flex w-full items-center justify-between pr-0'
            data-testid='ms-lib-navhead'
          >
            <span>Workspaces</span>
            <DialogTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label='Create workspace'
                  title='Create workspace'
                  data-testid='ms-lib-create-workspace'
                >
                  <PlusIcon aria-hidden='true' />
                </Button>
              }
            />
          </SidebarGroupLabel>
          <div data-testid='ms-lib-workspace-switcher' ref={switcherRef}>
            {WORKSPACES.map((workspace, index) => {
              const isActive = workspace.id === activeWorkspace.id
              const isSettingsMenuOpen =
                openSettingsWorkspaceId === workspace.id
              const isWorkspaceHighlighted =
                hoveredWorkspaceId === workspace.id ||
                focusedWorkspaceId === workspace.id ||
                isSettingsMenuOpen
              const isAdmin = workspace.role === 'Admin'
              const deleteDisabledReason = isSeedWorkspace(workspace.id)
                ? 'Seed workspaces cannot be deleted yet.'
                : WORKSPACES.length <= 1
                ? 'Keep at least one workspace.'
                : undefined

              return (
                <Fragment key={workspace.id}>
                  <div className={`relative isolate ${isActive ? 'pb-2' : ''}`}>
                    {isActive ? (
                      <span
                        aria-hidden='true'
                        className='pointer-events-none absolute inset-y-0 -left-2.5 -right-2.5 z-0 bg-(--canvas)'
                      />
                    ) : null}
                    {isActive ? (
                      <span
                        aria-hidden='true'
                        className='pointer-events-none absolute inset-y-0 -left-2 z-20 border-l-2 border-primary'
                      />
                    ) : null}
                    <SidebarMenu
                      aria-label={`${workspace.name} navigation`}
                      className={isActive ? 'relative z-10' : undefined}
                    >
                      <SidebarMenuItem
                        className={`relative isolate ${
                          isActive
                            ? 'border-t border-border first:border-t-0'
                            : ''
                        }`}
                        onMouseEnter={() => setHoveredWorkspaceId(workspace.id)}
                        onMouseLeave={() => setHoveredWorkspaceId(null)}
                        onPointerDownCapture={() => setFocusedWorkspaceId(null)}
                        onFocusCapture={event => {
                          const target = event.target
                          setFocusedWorkspaceId(
                            target instanceof HTMLElement &&
                              target.matches(':focus-visible')
                              ? workspace.id
                              : null
                          )
                        }}
                        onBlurCapture={event => {
                          const nextTarget = event.relatedTarget as Node | null
                          if (
                            !nextTarget ||
                            !event.currentTarget.contains(nextTarget)
                          ) {
                            setFocusedWorkspaceId(null)
                          }
                        }}
                      >
                        <span
                          aria-hidden='true'
                          className={`pointer-events-none absolute inset-y-0 -left-2.5 -right-2.5 z-0 transition-opacity duration-150 ${
                            isWorkspaceHighlighted ? 'opacity-100' : 'opacity-0'
                          } [@media_(hover:_none)]:opacity-100`}
                          style={{
                            backgroundImage:
                              'linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--sidebar-accent) 5%, transparent) 100%)'
                          }}
                        />
                        <div
                          className='relative z-10 flex min-w-0 items-center gap-1'
                          onClick={() => {
                            if (!isActive) switchWorkspace(workspace.id)
                          }}
                        >
                          <SidebarMenuButton
                            className='py-3 h-auto flex-1 mb-0 hover:bg-transparent active:bg-transparent data-active:bg-transparent'
                            isActive={isActive}
                            aria-label={`${workspace.name}, ${workspace.role}${
                              isActive ? ', active workspace' : ''
                            }`}
                            aria-pressed={isActive}
                            data-testid={
                              isActive
                                ? 'ms-lib-workspace-select'
                                : `ms-lib-workspace-row-${workspace.id}`
                            }
                          >
                            <div className='flex flex-col gap-0.5'>
                              <span
                                className='min-w-0 flex-1 truncate font-medium'
                                data-testid={
                                  isActive
                                    ? 'ms-lib-workspace-name'
                                    : `ms-lib-workspace-name-${workspace.id}`
                                }
                              >
                                {workspace.name}
                              </span>
                              {isActive && <div className='text-sm text-muted-foreground'>Free</div>}
                            </div>
                          </SidebarMenuButton>
                          <div className='relative ml-auto flex shrink-0 items-center gap-1'>
                            <Badge
                              className={`transition-opacity duration-150 ${
                                isWorkspaceHighlighted
                                  ? 'opacity-0'
                                  : 'opacity-100'
                              } ${
                                isAdmin
                                  ? '[@media_(hover:_none)]:opacity-100'
                                  : ''
                              }`}
                              status='outline'
                              count={workspace.role}
                            />
                            {isAdmin ? (
                              <Menu
                                open={isSettingsMenuOpen}
                                onOpenChange={open =>
                                  setOpenSettingsWorkspaceId(
                                    open ? workspace.id : null
                                  )
                                }
                              >
                                <SkyTooltip>
                                  <MenuTrigger
                                    render={
                                      <Button
                                        type='button'
                                        variant='ghost'
                                        size='icon-sm'
                                        className={`absolute right-0 top-1/2 z-10 -translate-y-1/2 transition-opacity duration-150 ${
                                          isWorkspaceHighlighted
                                            ? 'pointer-events-auto opacity-100'
                                            : 'pointer-events-none opacity-0'
                                        } data-popup-open:pointer-events-auto data-popup-open:opacity-100 [&:hover]:bg-transparent [&:active]:bg-transparent [@media_(hover:_none)]:static [@media_(hover:_none)]:translate-y-0 [@media_(hover:_none)]:pointer-events-auto [@media_(hover:_none)]:opacity-100`}
                                        aria-label={`${workspace.name} settings`}
                                        title={`${workspace.name} settings`}
                                        data-testid={
                                          isActive
                                            ? 'ms-lib-workspace-settings'
                                            : `ms-lib-workspace-settings-${workspace.id}`
                                        }
                                        onClick={event =>
                                          event.stopPropagation()
                                        }
                                      >
                                        <GearIcon aria-hidden='true' />
                                      </Button>
                                    }
                                  />
                                </SkyTooltip>
                                <MenuPortal>
                                  <MenuPositioner
                                    side='bottom'
                                    align='end'
                                    sideOffset={4}
                                  >
                                    <MenuPopup className='w-44'>
                                      <MenuItem
                                        onClick={event => {
                                          event.stopPropagation()
                                          setEditingWorkspace(workspace)
                                          setEditingWorkspaceName(
                                            workspace.name
                                          )
                                          setEditWorkspaceError(null)
                                        }}
                                      >
                                        Edit
                                      </MenuItem>
                                      <MenuSeparator />
                                      <SkyTooltip>
                                        <MenuItem
                                          variant='destructive'
                                          disabled={Boolean(
                                            deleteDisabledReason
                                          )}
                                          title={deleteDisabledReason}
                                          onClick={event => {
                                            event.stopPropagation()
                                            setWorkspaceToDelete(workspace)
                                            setDeleteWorkspaceError(null)
                                          }}
                                        >
                                          Delete workspace
                                        </MenuItem>
                                      </SkyTooltip>
                                    </MenuPopup>
                                  </MenuPositioner>
                                </MenuPortal>
                              </Menu>
                            ) : (
                              <SkyTooltip>
                                <span
                                  className={`absolute right-0 top-1/2 z-10 inline-flex -translate-y-1/2 transition-opacity duration-150 ${
                                    isWorkspaceHighlighted
                                      ? 'pointer-events-auto opacity-100'
                                      : 'pointer-events-none opacity-0'
                                  }`}
                                  tabIndex={0}
                                  title='Only workspace admins can manage settings'
                                  onClick={event => event.stopPropagation()}
                                >
                                  <Button
                                    type='button'
                                    variant='ghost'
                                    size='icon-sm'
                                    className='cursor-not-allowed text-muted-foreground opacity-60 [&:hover]:bg-transparent [&:active]:bg-transparent'
                                    disabled
                                    aria-label='Only workspace admins can manage settings'
                                    data-testid={`ms-lib-workspace-settings-${workspace.id}`}
                                  >
                                    <GearIcon aria-hidden='true' />
                                  </Button>
                                </span>
                              </SkyTooltip>
                            )}
                          </div>
                        </div>
                      </SidebarMenuItem>
                      {isActive ? children : null}
                    </SidebarMenu>
                  </div>
                  {index < WORKSPACES.length - 1 ? <Separator /> : null}
                </Fragment>
              )
            })}
          </div>
        </div>
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup aria-label='Create workspace'>
            <DialogHeader>
              <DialogTitle>Create workspace</DialogTitle>
            </DialogHeader>
            <form className='flex flex-col gap-4' onSubmit={submitWorkspace}>
              <FieldRoot>
                <FieldLabel>Workspace name</FieldLabel>
                <FieldControl
                  render={
                    <Input
                      autoFocus
                      required
                      value={workspaceName}
                      onChange={event => setWorkspaceName(event.target.value)}
                      placeholder='Enter workspace name'
                      data-testid='ms-lib-create-workspace-name'
                    />
                  }
                />
              </FieldRoot>
              {createWorkspaceError ? (
                <p className='text-sm text-destructive' role='alert'>
                  {createWorkspaceError}
                </p>
              ) : null}
              <DialogFooter className='flex-row justify-end gap-2'>
                <Button
                  type='button'
                  variant='secondary'
                  onClick={() => setCreateDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type='submit'
                  disabled={!workspaceName.trim()}
                  data-testid='ms-lib-create-workspace-submit'
                >
                  Create workspace
                </Button>
              </DialogFooter>
            </form>
          </DialogPopup>
        </DialogPortal>
      </Dialog>

      <Dialog
        open={editingWorkspace !== null}
        onOpenChange={open => {
          if (!open) {
            setEditingWorkspace(null)
            setEditingWorkspaceName('')
            setEditWorkspaceError(null)
          }
        }}
      >
        <DialogPortal>
          <DialogBackdrop />
          <DialogPopup aria-label='Edit workspace'>
            <DialogHeader>
              <DialogTitle>Edit workspace</DialogTitle>
            </DialogHeader>
            <form
              className='flex flex-col gap-4'
              onSubmit={submitWorkspaceEdit}
            >
              <FieldRoot>
                <FieldLabel>Workspace name</FieldLabel>
                <FieldControl
                  render={
                    <Input
                      autoFocus
                      required
                      value={editingWorkspaceName}
                      onChange={event =>
                        setEditingWorkspaceName(event.target.value)
                      }
                      data-testid='ms-lib-edit-workspace-name'
                    />
                  }
                />
              </FieldRoot>
              {editWorkspaceError ? (
                <p className='text-sm text-destructive' role='alert'>
                  {editWorkspaceError}
                </p>
              ) : null}
              <DialogFooter className='flex-row justify-end gap-2'>
                <Button
                  type='button'
                  variant='secondary'
                  onClick={() => setEditingWorkspace(null)}
                >
                  Cancel
                </Button>
                <Button
                  type='submit'
                  disabled={!editingWorkspaceName.trim()}
                  data-testid='ms-lib-edit-workspace-submit'
                >
                  Save changes
                </Button>
              </DialogFooter>
            </form>
          </DialogPopup>
        </DialogPortal>
      </Dialog>

      <AlertDialog
        open={workspaceToDelete !== null}
        onOpenChange={open => {
          if (!open) {
            if (isDeletingWorkspace) return
            setWorkspaceToDelete(null)
            setDeleteWorkspaceError(null)
          }
        }}
      >
        <AlertDialogPortal>
          <AlertDialogBackdrop />
          <AlertDialogPopup>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete workspace?</AlertDialogTitle>
              <AlertDialogDescription>
                {deleteWorkspaceError ??
                  `${
                    workspaceToDelete?.name ?? 'This workspace'
                  } and all its projects, missions, worlds, drones, AI models, and uploaded files will be permanently deleted.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className='flex-row justify-end gap-2'>
              <AlertDialogClose
                render={
                  <Button variant='outline' disabled={isDeletingWorkspace} />
                }
              >
                Cancel
              </AlertDialogClose>
              <Button
                variant='destructive'
                disabled={isDeletingWorkspace}
                onClick={confirmWorkspaceDelete}
                data-testid='ms-lib-delete-workspace-confirm'
              >
                {isDeletingWorkspace ? 'Deleting…' : 'Delete workspace'}
              </Button>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialogPortal>
      </AlertDialog>
    </>
  )
}
