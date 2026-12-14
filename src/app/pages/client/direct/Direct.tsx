/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, {
  MouseEventHandler,
  forwardRef,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAtom } from 'jotai';
import {
  Avatar,
  Box,
  Button,
  Dialog,
  Header,
  Icon,
  IconButton,
  Icons,
  Menu,
  MenuItem,
  Overlay,
  OverlayBackdrop,
  OverlayCenter,
  PopOut,
  RectCords,
  Spinner,
  Text,
  color,
  config,
  toRem,
} from 'folds';
import { postLeave } from 'neurone/lib/api/matrix/client/v3/rooms';
import { parseMatrixResp } from 'neurone/lib/matrix-request';
import { useVirtualizer } from '@tanstack/react-virtual';
import FocusTrap from 'focus-trap-react';
import { useNavigate } from 'react-router-dom';
import { activityTsScope, factoryRoomIdByActivity } from '../../../utils/sort';
import {
  NavButton,
  NavCategory,
  NavCategoryHeader,
  NavEmptyCenter,
  NavEmptyLayout,
  NavItem,
  NavItemContent,
} from '../../../components/nav';
import { getDirectCreatePath, getDirectRoomPath } from '../../pathUtils';
import { useSelectedRoom } from '../../../hooks/router/useSelectedRoom';
import { VirtualTile } from '../../../components/virtualizer';
import { RoomNavCategoryButton, RoomNavItem, ThreadNavItems } from '../../../features/room-nav';
import { makeNavCategoryId } from '../../../state/closedNavCategories';
import { useCategoryHandler } from '../../../hooks/useCategoryHandler';
import { useNavToActivePathMapper } from '../../../hooks/useNavToActivePathMapper';
import { useDirectRooms } from './useDirectRooms';
import { useFavouriteRooms } from '../../../hooks/useFavouriteRooms';
import { PageNav, PageNavContent, PageNavHeader } from '../../../components/page';
import { useClosedNavCategoriesAtom } from '../../../state/hooks/closedNavCategories';
import { stopPropagation } from '../../../utils/keyboard';
import {
  getRoomNotificationMode,
  useRoomsNotificationPreferencesContext,
} from '../../../hooks/useRoomsNotificationPreferences';
import { useDirectCreateSelected } from '../../../hooks/router/useDirectSelected';
import { roomToNotificationsAtom } from '../../../state/room/roomToNotifications';
import {
  getRoomTotalNotifications,
  useRoomsNotifications,
  useRoomsTotalNotifications,
} from '../../../state/hooks/roomNotifications';
import { useRoomHeroes } from '../../../hooks/storage/useRoomHeros';
import { useGetRoomName } from '../../../hooks/storage/useGetRoomName';
import { useGetRoomAvatar } from '../../../hooks/storage/useGetRoomAvatar';
import { useObservableValue } from '../../../hooks/useObservableValue';
import { useClient } from '../../../hooks/useClient';
import { unreadRoomsAtom } from '../../../state/room/roomToUnread';
import { useRoomsUnread } from '../../../state/hooks/unread';
import { useRoomsLatestEvent } from '../../../hooks/useRoomsLatestEvent';
import { useMarkMultipleRoomsAsRead } from '../../../hooks/useMarkAsRead';
import { AsyncStatus, useAsyncCallback } from '../../../hooks/useAsyncCallback';
import { rateLimitedActions } from '../../../utils/matrix';
import { deleteJoinRooms } from '../../../../client/syncWriter/utils';

/**
 * A DM is abandoned when we are the only joined member left and nobody else is
 * invited: the other person has left (or rejected the invite, or was banned).
 * Uses the server-provided room summary counts, so it works with lazy-loaded members.
 */
const useAbandonedDirects = (directs: string[]): string[] => {
  const ct = useClient();
  const roomToSummary = useObservableValue(ct.roomToSummary);
  return useMemo(
    () =>
      directs.filter((roomId) => {
        const summary = roomToSummary.get(roomId);
        if (!summary) return false;
        const joined = summary['m.joined_member_count'];
        const invited = summary['m.invited_member_count'] ?? 0;
        return joined !== undefined && joined <= 1 && invited === 0;
      }),
    [directs, roomToSummary]
  );
};

type LeaveAbandonedDirectsPromptProps = {
  roomIds: string[];
  onClose: () => void;
};
function LeaveAbandonedDirectsPrompt({ roomIds, onClose }: LeaveAbandonedDirectsPromptProps) {
  const ct = useClient();
  const [leaveState, leaveAll] = useAsyncCallback(
    useCallback(async () => {
      let failed = false;
      await rateLimitedActions(roomIds, async (roomId) => {
        const response = await ct.requestAuthJSON(postLeave({ pathParams: { roomId } }));
        const [err] = await parseMatrixResp(response);
        if (err) {
          if (err.status !== 429) failed = true;
          return err;
        }
        deleteJoinRooms(ct, [roomId]);
        return undefined;
      });
      if (failed) throw new Error('Failed to leave some direct messages!');
    }, [ct, roomIds])
  );
  const leaving = leaveState.status === AsyncStatus.Loading;
  const done = leaveState.status === AsyncStatus.Success;
  const count = roomIds.length;

  return (
    <Overlay open backdrop={<OverlayBackdrop />}>
      <OverlayCenter>
        <FocusTrap
          focusTrapOptions={{
            initialFocus: false,
            onDeactivate: onClose,
            clickOutsideDeactivates: !leaving,
            escapeDeactivates: stopPropagation,
          }}
        >
          <Dialog variant="Surface">
            <Header
              style={{
                padding: `0 ${config.space.S200} 0 ${config.space.S400}`,
                borderBottomWidth: config.borderWidth.B300,
              }}
              variant="Surface"
              size="500"
            >
              <Box grow="Yes">
                <Text size="H4">Leave Abandoned DMs</Text>
              </Box>
              <IconButton size="300" onClick={onClose} radii="300" disabled={leaving}>
                <Icon src={Icons.Cross} />
              </IconButton>
            </Header>
            <Box style={{ padding: config.space.S400 }} direction="Column" gap="400">
              <Box direction="Column" gap="200">
                <Text priority="400">
                  {done
                    ? `Left ${count} direct message${count === 1 ? '' : 's'}.`
                    : `Leave ${count} direct message${
                        count === 1 ? '' : 's'
                      } where the other person has already left?`}
                </Text>
                {leaveState.status === AsyncStatus.Error && (
                  <Text style={{ color: color.Critical.Main }} size="T300">
                    Failed to leave some direct messages!
                  </Text>
                )}
              </Box>
              {done ? (
                <Button variant="Secondary" onClick={onClose}>
                  <Text size="B400">Close</Text>
                </Button>
              ) : (
                <Button
                  variant="Critical"
                  onClick={leaving || count === 0 ? undefined : leaveAll}
                  before={
                    leaving ? <Spinner fill="Solid" variant="Critical" size="200" /> : undefined
                  }
                  aria-disabled={leaving || count === 0}
                >
                  <Text size="B400">{leaving ? 'Leaving...' : 'Leave'}</Text>
                </Button>
              )}
            </Box>
          </Dialog>
        </FocusTrap>
      </OverlayCenter>
    </Overlay>
  );
}

type DirectMenuProps = {
  requestClose: () => void;
  onLeaveAbandoned: (roomIds: string[]) => void;
};
const DirectMenu = forwardRef<HTMLDivElement, DirectMenuProps>(
  ({ requestClose, onLeaveAbandoned }, ref) => {
    const directRooms = useDirectRooms();
    const abandonedRooms = useAbandonedDirects(directRooms);

    const roomToNotifications = useRoomsNotifications(directRooms, roomToNotificationsAtom);
    const notifications = useRoomsTotalNotifications(roomToNotifications);
    const unreadRooms = useRoomsUnread(directRooms, unreadRoomsAtom);

    const unreadOrNotification = (notifications && notifications.count > 0) || unreadRooms.size > 0;

    const markAsRead = useMarkMultipleRoomsAsRead(directRooms, roomToNotifications, unreadRooms);

    const handleMarkAsRead = () => {
      markAsRead();
      requestClose();
    };

    const handleLeaveAbandoned = () => {
      if (abandonedRooms.length === 0) return;
      onLeaveAbandoned(abandonedRooms);
      requestClose();
    };

    return (
      <Menu ref={ref} style={{ maxWidth: toRem(200), width: '100vw' }}>
        <Box direction="Column" gap="100" style={{ padding: config.space.S100 }}>
          <MenuItem
            onClick={unreadOrNotification ? handleMarkAsRead : undefined}
            size="300"
            after={<Icon size="100" src={Icons.CheckTwice} />}
            radii="300"
            aria-disabled={!unreadOrNotification}
          >
            <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
              Mark as Read
            </Text>
          </MenuItem>
          <MenuItem
            onClick={handleLeaveAbandoned}
            size="300"
            variant="Critical"
            fill="None"
            after={<Icon size="100" src={Icons.ArrowGoLeft} />}
            radii="300"
            aria-disabled={abandonedRooms.length === 0}
          >
            <Text style={{ flexGrow: 1 }} as="span" size="T300" truncate>
              Leave Abandoned DMs
              {abandonedRooms.length > 0 ? ` (${abandonedRooms.length})` : ''}
            </Text>
          </MenuItem>
        </Box>
      </Menu>
    );
  }
);

function DirectHeader() {
  const [menuAnchor, setMenuAnchor] = useState<RectCords>();
  const [leaveRoomIds, setLeaveRoomIds] = useState<string[]>();

  const handleOpenMenu: MouseEventHandler<HTMLButtonElement> = (evt) => {
    const cords = evt.currentTarget.getBoundingClientRect();
    setMenuAnchor((currentState) => {
      if (currentState) return undefined;
      return cords;
    });
  };

  return (
    <>
      <PageNavHeader>
        <Box alignItems="Center" grow="Yes" gap="300">
          <Box grow="Yes">
            <Text size="H4" truncate>
              Direct Messages
            </Text>
          </Box>
          <Box>
            <IconButton aria-pressed={!!menuAnchor} variant="Background" onClick={handleOpenMenu}>
              <Icon src={Icons.VerticalDots} size="200" />
            </IconButton>
          </Box>
        </Box>
      </PageNavHeader>
      <PopOut
        anchor={menuAnchor}
        position="Bottom"
        align="End"
        offset={6}
        content={
          <FocusTrap
            focusTrapOptions={{
              initialFocus: false,
              returnFocusOnDeactivate: false,
              onDeactivate: () => setMenuAnchor(undefined),
              clickOutsideDeactivates: true,
              isKeyForward: (evt: KeyboardEvent) => evt.key === 'ArrowDown',
              isKeyBackward: (evt: KeyboardEvent) => evt.key === 'ArrowUp',
              escapeDeactivates: stopPropagation,
            }}
          >
            <DirectMenu
              requestClose={() => setMenuAnchor(undefined)}
              onLeaveAbandoned={setLeaveRoomIds}
            />
          </FocusTrap>
        }
      />
      {leaveRoomIds && (
        <LeaveAbandonedDirectsPrompt
          roomIds={leaveRoomIds}
          onClose={() => setLeaveRoomIds(undefined)}
        />
      )}
    </>
  );
}

function DirectEmpty() {
  const navigate = useNavigate();

  return (
    <NavEmptyCenter>
      <NavEmptyLayout
        icon={<Icon size="600" src={Icons.Mention} />}
        title={
          <Text size="H5" align="Center">
            No Direct Messages
          </Text>
        }
        content={
          <Text size="T300" align="Center">
            You do not have any direct messages yet.
          </Text>
        }
        options={
          <Button variant="Secondary" size="300" onClick={() => navigate(getDirectCreatePath())}>
            <Text size="B300" truncate>
              Direct Message
            </Text>
          </Button>
        }
      />
    </NavEmptyCenter>
  );
}

const DEFAULT_CATEGORY_ID = makeNavCategoryId('direct', 'direct');
const FAVOURITE_CATEGORY_ID = makeNavCategoryId('direct', 'favourite');
export function Direct() {
  const ct = useClient();
  useNavToActivePathMapper('direct');
  const scrollRef = useRef<HTMLDivElement>(null);
  const directs = useDirectRooms();
  const favouriteRooms = useFavouriteRooms();
  const [favouriteRoomIds, otherRoomIds] = useMemo(() => {
    const favs: string[] = [];
    const others: string[] = [];
    directs.forEach((roomId) => {
      if (favouriteRooms.has(roomId)) favs.push(roomId);
      else others.push(roomId);
    });
    return [favs, others];
  }, [directs, favouriteRooms]);

  const getRoomHeroes = useRoomHeroes();
  const getRoomName = useGetRoomName(getRoomHeroes);
  const getRoomAvatar = useGetRoomAvatar(getRoomHeroes);

  const roomToJoinRule = useObservableValue(ct.roomToJoinRule);
  const roomToNotifications = useRoomsNotifications(directs, roomToNotificationsAtom);
  const unreadRooms = useRoomsUnread(directs, unreadRoomsAtom);
  const roomToLatestEvent = useRoomsLatestEvent(directs);
  const roomToTimeline = useObservableValue(ct.roomToTimeline);

  const notificationPreferences = useRoomsNotificationPreferencesContext();
  const navigate = useNavigate();

  const createDirectSelected = useDirectCreateSelected();

  const selectedRoomId = useSelectedRoom();
  const noRoomToDisplay = directs.length === 0;
  const [closedCategories, setClosedCategories] = useAtom(useClosedNavCategoriesAtom());

  const sortNavRooms = useCallback(
    (list: string[], categoryId: string): string[] => {
      if (closedCategories.has(categoryId)) {
        return Array.from(list)
          .filter((roomId) => {
            if (roomId === selectedRoomId) return true;
            const notification = roomToNotifications.get(roomId);
            if (!notification) return false;
            const total = getRoomTotalNotifications(notification);
            return total.count > 0 || unreadRooms.has(roomId);
          })
          .sort(factoryRoomIdByActivity(activityTsScope(ct, roomToLatestEvent)));
      }
      return Array.from(list).sort(factoryRoomIdByActivity(activityTsScope(ct, roomToLatestEvent)));
    },
    [ct, closedCategories, roomToNotifications, unreadRooms, roomToLatestEvent, selectedRoomId]
  );

  const sortedDirects = useMemo(
    () => sortNavRooms(otherRoomIds, DEFAULT_CATEGORY_ID),
    [sortNavRooms, otherRoomIds]
  );
  const sortedFavourites = useMemo(
    () => sortNavRooms(favouriteRoomIds, FAVOURITE_CATEGORY_ID),
    [sortNavRooms, favouriteRoomIds]
  );

  const renderRoom = (roomId: string) => {
    const selected = selectedRoomId === roomId;
    const n = roomToNotifications.get(roomId);
    const notifications = n && getRoomTotalNotifications(n, true);
    const threadNotifications = n?.threads;
    const timeline = roomToTimeline.get(roomId);

    return (
      <>
        <RoomNavItem
          key={roomId}
          roomId={roomId}
          roomName={getRoomName(roomId) ?? 'Unknown'}
          avatarUrl={getRoomAvatar(roomId)}
          selected={selected}
          showAvatar
          joinRule={roomToJoinRule.get(roomId)}
          linkPath={getDirectRoomPath(ct.roomToAlias.read.get(roomId) ?? roomId)}
          notificationMode={getRoomNotificationMode(notificationPreferences, roomId)}
          notifications={notifications}
          unread={unreadRooms.has(roomId)}
        />
        {timeline && threadNotifications && threadNotifications.size > 0 && (
          <ThreadNavItems
            linkPath={getDirectRoomPath(ct.roomToAlias.read.get(roomId) ?? roomId)}
            roomSelected={selectedRoomId === roomId}
            timeline={timeline}
            threadNotifications={threadNotifications}
          />
        )}
      </>
    );
  };

  const virtualizer = useVirtualizer({
    count: sortedDirects.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 38,
    overscan: 10,
  });

  const handleCategoryClick = useCategoryHandler(setClosedCategories, (categoryId) =>
    closedCategories.has(categoryId)
  );

  return (
    <PageNav>
      <DirectHeader />
      {noRoomToDisplay ? (
        <DirectEmpty />
      ) : (
        <PageNavContent scrollRef={scrollRef}>
          <Box direction="Column" gap="300">
            <NavCategory>
              <NavItem variant="Background" radii="400" aria-selected={createDirectSelected}>
                <NavButton onClick={() => navigate(getDirectCreatePath())}>
                  <NavItemContent>
                    <Box as="span" grow="Yes" alignItems="Center" gap="200">
                      <Avatar size="200" radii="400">
                        <Icon src={Icons.Plus} size="100" />
                      </Avatar>
                      <Box as="span" grow="Yes">
                        <Text as="span" size="Inherit" truncate>
                          Create Chat
                        </Text>
                      </Box>
                    </Box>
                  </NavItemContent>
                </NavButton>
              </NavItem>
            </NavCategory>
            {favouriteRoomIds.length > 0 && (
              <NavCategory>
                <NavCategoryHeader>
                  <RoomNavCategoryButton
                    closed={closedCategories.has(FAVOURITE_CATEGORY_ID)}
                    data-category-id={FAVOURITE_CATEGORY_ID}
                    onClick={handleCategoryClick}
                  >
                    Favourites
                  </RoomNavCategoryButton>
                </NavCategoryHeader>
                {sortedFavourites.map((roomId) => (
                  <div key={roomId}>{renderRoom(roomId)}</div>
                ))}
              </NavCategory>
            )}
            {(otherRoomIds.length > 0 || favouriteRoomIds.length === 0) && (
              <NavCategory>
                <NavCategoryHeader>
                  <RoomNavCategoryButton
                    closed={closedCategories.has(DEFAULT_CATEGORY_ID)}
                    data-category-id={DEFAULT_CATEGORY_ID}
                    onClick={handleCategoryClick}
                  >
                    Chats
                  </RoomNavCategoryButton>
                </NavCategoryHeader>
                <div
                  style={{
                    position: 'relative',
                    height: virtualizer.getTotalSize(),
                  }}
                >
                  {virtualizer.getVirtualItems().map((vItem) => (
                    <VirtualTile
                      virtualItem={vItem}
                      key={vItem.index}
                      ref={virtualizer.measureElement}
                    >
                      {renderRoom(sortedDirects[vItem.index])}
                    </VirtualTile>
                  ))}
                </div>
              </NavCategory>
            )}
          </Box>
        </PageNavContent>
      )}
    </PageNav>
  );
}
