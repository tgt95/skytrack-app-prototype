import { useState } from "react";
import {
  BellIcon,
  CheckIcon,
  DroneIcon,
  ShareNetworkIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { Badge } from "skytrack-ui/badge";
import { Button } from "skytrack-ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "skytrack-ui/empty";
import {
  Popover,
  PopoverArrow,
  PopoverPopup,
  PopoverPortal,
  PopoverPositioner,
  PopoverTitle,
  PopoverTrigger,
} from "skytrack-ui/popover";
import { Tabs, TabsList, TabsPanel, TabsTab } from "skytrack-ui/tabs";
import notificationSeeds from "@/features/library/database/seeds/notifications.json";

type NotificationCategory = "mission" | "shared" | "workspace";
type NotificationFilter = "all" | "unread" | NotificationCategory;

interface NotificationRecord {
  id: string;
  category: NotificationCategory;
  title: string;
  description: string;
  actor: string;
  time: string;
  period: "Today" | "Yesterday";
  read: boolean;
}

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  mission: "Mission activity",
  shared: "Shared projects",
  workspace: "Workspace updates",
};

const INITIAL_NOTIFICATIONS = notificationSeeds as NotificationRecord[];

function NotificationIcon({ category }: { category: NotificationCategory }) {
  const Icon =
    category === "mission"
      ? DroneIcon
      : category === "shared"
        ? ShareNetworkIcon
        : UsersIcon;
  return <Icon aria-hidden="true" className="size-5" />;
}

export function NotificationsPopover() {
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [open, setOpen] = useState(false);
  const unreadCount = notifications.filter((item) => !item.read).length;
  const visibleNotifications = notifications.filter((item) => {
    if (filter === "unread") return !item.read;
    if (filter === "all") return true;
    return item.category === filter;
  });
  const filters: { id: NotificationFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "unread", label: "Unread" },
    { id: "mission", label: "Missions" },
    { id: "shared", label: "Shared" },
    { id: "workspace", label: "Workspace" },
  ];

  const toggleRead = (id: string) => {
    setNotifications((current) =>
      current.map((item) =>
        item.id === id ? { ...item, read: !item.read } : item,
      ),
    );
  };

  const markAllRead = () => {
    setNotifications((current) =>
      current.map((item) => ({ ...item, read: true })),
    );
  };

  const groups = ["Today", "Yesterday"] as const;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`Notifications${
          unreadCount > 0 ? `, ${unreadCount} unread` : ""
        }`}
        data-testid="ms-lib-notifications-trigger"
        render={
          <Button type="button" size="icon" variant="ghost">
            <Badge dot={unreadCount > 0} status="error">
              <BellIcon aria-hidden="true" />
            </Badge>
          </Button>
        }
      />
      <PopoverPortal>
        <PopoverPositioner side="right" align="end" sideOffset={4}>
          <PopoverPopup
            className="w-[min(28rem,calc(100vw-2rem))] max-w-none max-h-[min(80vh,42rem)] overflow-hidden rounded-(--radius) border border-border bg-card p-0 text-foreground shadow-lg"
            aria-label="Notifications"
            data-testid="ms-lib-notifications-popover"
          >
            <PopoverArrow />
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <PopoverTitle>
                Notifications
              </PopoverTitle>
              <Button
                size="sm"
                variant="ghost"
                onClick={markAllRead}
                disabled={unreadCount === 0}
                data-testid="ms-lib-notifications-mark-all-read"
              >
                <CheckIcon aria-hidden="true" /> Mark all as read
              </Button>
            </div>
            <Tabs
              value={filter}
              onValueChange={(value) => setFilter(value as NotificationFilter)}
              className="gap-0"
            >
              <div className="overflow-x-auto border-b border-border px-4">
                <TabsList
                  variant="line"
                  size="sm"
                  aria-label="Filter notifications"
                  className="w-full min-w-max gap-4 border-0"
                  data-testid="ms-lib-notification-filters"
                >
                  {filters.map(({ id, label }) => (
                    <TabsTab
                      key={id}
                      value={id}
                      data-testid={`ms-lib-notification-filter-${id}`}
                    >
                      {label}
                      {id === "all" ? ` (${notifications.length})` : null}
                      {id === "unread" ? ` (${unreadCount})` : null}
                    </TabsTab>
                  ))}
                </TabsList>
              </div>
              {filters.map(({ id }) => (
                <TabsPanel
                  key={id}
                  value={id}
                  className="max-h-[min(64vh,34rem)] overflow-y-auto p-3 outline-none bg-(--canvas)"
                  data-testid={`ms-lib-notification-panel-${id}`}
                >
                  {visibleNotifications.length === 0 ? (
                    <Empty data-testid="ms-lib-notifications-empty">
                      <EmptyMedia icon={BellIcon} />
                      <EmptyTitle role="heading" aria-level={2}>
                        You're all caught up
                      </EmptyTitle>
                      <EmptyDescription>
                        New updates will appear here.
                      </EmptyDescription>
                    </Empty>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {groups.map((period) => {
                        const groupItems = visibleNotifications.filter(
                          (item) => item.period === period,
                        );
                        if (groupItems.length === 0) return null;

                        return (
                          <section
                            key={period}
                            aria-label={period}
                            data-testid={`ms-lib-notification-group-${period.toLowerCase()}`}
                          >
                            <div className="sub-heading mb-2 mt-4 text-xs">
                              {period}
                            </div>
                            <div className="overflow-hidden rounded-(--radius) border border-(--border) bg-card">
                              {groupItems.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  className="flex w-full items-start gap-3 border-b border-(--border) p-3 text-left last:border-b-0 hover:bg-(--accent)/40 focus-visible:outline-2 focus-visible:outline-(--ring) cursor-pointer"
                                  aria-label={`${
                                    item.read ? "Mark unread" : "Mark read"
                                  }: ${item.title}`}
                                  aria-pressed={item.read}
                                  onClick={() => toggleRead(item.id)}
                                  data-testid={`ms-lib-notification-${item.id}`}
                                >
                                  <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-(--accent) text-(--accent-foreground)">
                                    <NotificationIcon
                                      category={item.category}
                                    />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="flex flex-wrap items-center gap-2">
                                      <span className="font-medium">
                                        {item.title}
                                      </span>
                                      {!item.read ? (
                                        <span
                                          className="size-2 rounded-full bg-(--destructive)"
                                          aria-label="Unread"
                                        />
                                      ) : null}
                                    </span>
                                    <span className="mt-1 block text-sm text-muted-foreground">
                                      {item.description}
                                    </span>
                                    <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                      <span>{item.actor}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.time}</span>
                                      <Badge
                                        className="rounded-(--radius)"
                                        count={CATEGORY_LABELS[item.category]}
                                        variant="outline"
                                      />
                                    </span>
                                  </span>
                                </button>
                              ))}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  )}
                </TabsPanel>
              ))}
            </Tabs>
          </PopoverPopup>
        </PopoverPositioner>
      </PopoverPortal>
    </Popover>
  );
}
