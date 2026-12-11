import {
  ArrowSquareOutIcon,
  BookOpenIcon,
  ClockIcon,
  DroneIcon,
  FoldersIcon,
  GlobeHemisphereWestIcon,
  HouseIcon,
  NotepadIcon,
  PackageIcon,
  ShareNetworkIcon,
  SquaresFourIcon,
  StarIcon
} from '@phosphor-icons/react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem
} from 'skytrack-ui/sidebar'
import { Separator } from 'skytrack-ui/separator'
import { LibraryAccountFooter } from './account/library-account-footer.tsx'
import { LibraryWorkspaceSwitcher } from './workspace/library-workspace-switcher.tsx'
import type { AccountProfile } from './account/account-menu-state.ts'
import type { AccountMenuPanel } from '@/ui/components/account-menu'
import type { WorkspaceDefinition } from './workspace/workspace-data.ts'
import type { LibrarySection } from './library-types'
import {
  DEV_SCENARIO_IDS,
  useDevScenarioEnabled
} from '@/shared/dev-scenario-state'

type NavItem = { id: LibrarySection; label: string; icon: typeof HouseIcon }
const NAV_MAIN: NavItem[] = [
  { id: 'home', label: 'Home', icon: HouseIcon },
  { id: 'recent', label: 'Recent', icon: ClockIcon },
  { id: 'shared', label: 'Shared with me', icon: ShareNetworkIcon }
]
const LEARN_URL = 'https://getskytrack.com/help/category/get-builders-insights'

export default function LibrarySidebar ({
  hidden = false,
  section,
  hasStarredItems,
  isSharedAccountsDetail,
  activeWorkspace,
  accountProfile,
  themePreference,
  onNavigateSection,
  onSwitchWorkspace,
  onAnnounce,
  onOpenAccountPanel,
  onUpdateThemePreference
}: {
  hidden?: boolean
  section: LibrarySection
  hasStarredItems: boolean
  isSharedAccountsDetail: boolean
  activeWorkspace: WorkspaceDefinition
  accountProfile: AccountProfile
  themePreference: 'light' | 'dark' | 'system'
  onNavigateSection: (section: LibrarySection) => void
  onSwitchWorkspace: (id: string) => void
  onAnnounce: (message: string) => void
  onOpenAccountPanel: (panel: AccountMenuPanel) => void
  onUpdateThemePreference: (preference: 'light' | 'dark' | 'system') => void
}) {
  const libraryEmptyStateEnabled = useDevScenarioEnabled(
    DEV_SCENARIO_IDS.libraryEmptyState
  )
  if (hidden) return null

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon
    const active = section === item.id && !isSharedAccountsDetail
    return (
      <SidebarMenuItem key={item.id}>
        <SidebarMenuButton
          size='default'
          isActive={active}
          tooltip={item.label}
          data-testid={`ms-lib-nav-${item.id}`}
          onClick={() => onNavigateSection(item.id)}
        >
          <Icon aria-hidden='true' weight={active ? 'fill' : 'regular'} />
          <span>{item.label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    )
  }

  const renderSectionItem = (
    id: LibrarySection,
    label: string,
    Icon: typeof HouseIcon,
    testId: string
  ) => {
    const active = section === id
    return (
      <SidebarMenuItem key={id}>
        <SidebarMenuButton
          size='default'
          isActive={active}
          tooltip={label}
          data-testid={testId}
          onClick={() => onNavigateSection(id)}
        >
          <Icon aria-hidden='true' weight={active ? 'fill' : 'regular'} />
          <span>{label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    )
  }

  return (
    <Sidebar
      collapsible='none'
      aria-label='Workspace navigation'
      data-testid='ms-lib-sidebar'
      className='bg-card'
    >
      <SidebarContent>
        <SidebarGroup aria-label='Main'>
          <SidebarMenu>{NAV_MAIN.map(renderNavItem)}</SidebarMenu>
        </SidebarGroup>
        <Separator />
        <SidebarGroup aria-label='Learning resources'>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size='default'
                nativeButton={false}
                render={
                  <a
                    href={LEARN_URL}
                    target='_blank'
                    rel='noreferrer'
                    onClick={event => {
                      if (libraryEmptyStateEnabled) {
                        event.preventDefault()
                        onNavigateSection('learn')
                        return
                      }
                      onAnnounce('Learning opens SkyTrack help in a new tab.')
                    }}
                  />
                }
                isActive={section === 'learn'}
                tooltip='Learning'
                data-testid='ms-lib-nav-learn'
              >
                <BookOpenIcon
                  aria-hidden='true'
                  weight={section === 'learn' ? 'fill' : 'regular'}
                />
                <span>Learning</span>
                {!libraryEmptyStateEnabled ? (
                  <ArrowSquareOutIcon
                    aria-hidden='true'
                    className='ml-auto'
                    data-testid='ms-lib-external'
                  />
                ) : null}
              </SidebarMenuButton>
            </SidebarMenuItem>
            {renderSectionItem(
              'templates',
              'Mission templates',
              SquaresFourIcon,
              'ms-lib-nav-templates'
            )}
            {renderSectionItem(
              'logs',
              'Log analysis',
              NotepadIcon,
              'ms-lib-nav-logs'
            )}
          </SidebarMenu>
        </SidebarGroup>
        <Separator />
        <SidebarGroup>
          <SidebarGroupLabel data-testid='ms-lib-navhead'>
            Starred
          </SidebarGroupLabel>
          <SidebarMenu>
            {hasStarredItems ? (
              renderSectionItem(
                'starred',
                'Starred',
                StarIcon,
                'ms-lib-nav-starred'
              )
            ) : (
              <SidebarMenuItem>
                <SidebarMenuButton
                  size='default'
                  isActive={section === 'starred'}
                  tooltip='No starred items'
                  data-testid='ms-lib-nav-empty'
                  onClick={() => onNavigateSection('starred')}
                >
                  <FoldersIcon
                    aria-hidden='true'
                    weight={section === 'starred' ? 'fill' : 'regular'}
                  />
                  <span>No starred items</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </SidebarGroup>
        <Separator variant='section' shadowPosition='top' />
        <SidebarGroup className='p-0'>
          <LibraryWorkspaceSwitcher
            activeWorkspace={activeWorkspace}
            onSwitchWorkspace={onSwitchWorkspace}
            onAnnounce={onAnnounce}
          >
            {renderSectionItem(
              'projects',
              'Projects',
              FoldersIcon,
              'ms-lib-nav-projects'
            )}
            {renderSectionItem(
              'worlds',
              'Worlds',
              GlobeHemisphereWestIcon,
              'ms-lib-nav-worlds'
            )}
            {renderSectionItem(
              'drones',
              'Drones',
              DroneIcon,
              'ms-lib-nav-drones'
            )}
            {renderSectionItem(
              'aimodels',
              'AI models',
              PackageIcon,
              'ms-lib-nav-aimodels'
            )}
          </LibraryWorkspaceSwitcher>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter
        className='border-t border-border'
        data-testid='ms-lib-side-foot'
      >
        <LibraryAccountFooter
          accountProfile={accountProfile}
          themePreference={themePreference}
          onOpenAccountPanel={onOpenAccountPanel}
          onUpdateThemePreference={onUpdateThemePreference}
        />
      </SidebarFooter>
    </Sidebar>
  )
}
