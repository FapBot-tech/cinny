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
import { useNavigate } from 'react-router-dom';
import {
  Avatar,
  Box,
  Button,
  Icon,
  IconButton,
  Icons,
  Menu,
  MenuItem,
  PopOut,
  RectCords,
  Text,
  config,
  toRem,
} from 'folds';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useAtom } from 'jotai';
import FocusTrap from 'focus-trap-react';
import { activityTsScope, factoryRoomIdByActivity, factoryRoomIdByAtoZ } from '../../../utils/sort';
import {
  NavButton,
  NavCategory,
  NavCategoryHeader,
  NavEmptyCenter,
  NavEmptyLayout,
  NavItem,
  NavItemContent,
  NavLink,
} from '../../../components/nav';
import {
  getExplorePath,
  getHomeCreatePath,
  getHomeRoomPath,
  getHomeSearchPath,
} from '../../pathUtils';
import { useSelectedRoom } from '../../../hooks/router/useSelectedRoom';
import {
  useHomeCreateSelected,
  useHomeSearchSelected,
} from '../../../hooks/router/useHomeSelected';
import { useHomeFavouriteRooms, useHomeRooms } from './useHomeRooms';
import { VirtualTile } from '../../../components/virtualizer';
import { RoomNavCategoryButton, RoomNavItem, ThreadNavItems } from '../../../features/room-nav';
import { makeNavCategoryId } from '../../../state/closedNavCategories';
import { useCategoryHandler } from '../../../hooks/useCategoryHandler';
import { useNavToActivePathMapper } from '../../../hooks/useNavToActivePathMapper';
import { PageNav, PageNavHeader, PageNavContent } from '../../../components/page';
import { useClosedNavCategoriesAtom } from '../../../state/hooks/closedNavCategories';
import { stopPropagation } from '../../../utils/keyboard';
import { useSetting } from '../../../state/hooks/settings';
import {
  getRoomNotificationMode,
  useRoomsNotificationPreferencesContext,
} from '../../../hooks/useRoomsNotificationPreferences';
import { useIsAdmin } from '../../../hooks/useIsAdmin';
import { useClient } from '../../../hooks/useClient';
import { useGetRoomName } from '../../../hooks/storage/useGetRoomName';
import { useRoomHeroes } from '../../../hooks/storage/useRoomHeros';
import { useObservableValue } from '../../../hooks/useObservableValue';
import {
  getRoomTotalNotifications,
  useRoomsNotifications,
  useRoomsTotalNotifications,
} from '../../../state/hooks/roomNotifications';
import { roomToNotificationsAtom } from '../../../state/room/roomToNotifications';
import { useGetRoomAvatar } from '../../../hooks/storage/useGetRoomAvatar';
import { unreadRoomsAtom } from '../../../state/room/roomToUnread';
import { useRoomsUnread } from '../../../state/hooks/unread';
import { useRoomsLatestEvent } from '../../../hooks/useRoomsLatestEvent';
import { useMarkMultipleRoomsAsRead } from '../../../hooks/useMarkAsRead';

type HomeMenuProps = {
  requestClose: () => void;
};
const HomeMenu = forwardRef<HTMLDivElement, HomeMenuProps>(({ requestClose }, ref) => {
  const orphanRooms = useHomeRooms();

  const roomToNotifications = useRoomsNotifications(orphanRooms, roomToNotificationsAtom);
  const notifications = useRoomsTotalNotifications(roomToNotifications);
  const unreadRooms = useRoomsUnread(orphanRooms, unreadRoomsAtom);

  const unreadOrNotification = (notifications && notifications.count > 0) || unreadRooms.size > 0;

  const markAsRead = useMarkMultipleRoomsAsRead(orphanRooms, roomToNotifications, unreadRooms);

  const handleMarkAsRead = () => {
    markAsRead();
    requestClose();
  };

  return (
    <Menu ref={ref} style={{ maxWidth: toRem(160), width: '100vw' }}>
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
      </Box>
    </Menu>
  );
});

function HomeHeader() {
  const [menuAnchor, setMenuAnchor] = useState<RectCords>();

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
              Home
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
            <HomeMenu requestClose={() => setMenuAnchor(undefined)} />
          </FocusTrap>
        }
      />
    </>
  );
}

function HomeEmpty() {
  const navigate = useNavigate();
  const isAdmin = useIsAdmin();

  return (
    <NavEmptyCenter>
      <NavEmptyLayout
        icon={<Icon size="600" src={Icons.Hash} />}
        title={
          <Text size="H5" align="Center">
            No Rooms
          </Text>
        }
        content={
          <Text size="T300" align="Center">
            You do not have any rooms yet.
          </Text>
        }
        options={
          <>
            {isAdmin && (
              <Button onClick={() => navigate(getHomeCreatePath())} variant="Secondary" size="300">
                <Text size="B300" truncate>
                  Create Room
                </Text>
              </Button>
            )}
            <Button
              onClick={() => navigate(getExplorePath())}
              variant="Secondary"
              fill="Soft"
              size="300"
            >
              <Text size="B300" truncate>
                Explore Community Rooms
              </Text>
            </Button>
          </>
        }
      />
    </NavEmptyCenter>
  );
}

const DEFAULT_CATEGORY_ID = makeNavCategoryId('home', 'room');
const FAVOURITE_CATEGORY_ID = makeNavCategoryId('home', 'favourite');
export function Home() {
  const ct = useClient();
  const isAdmin = useIsAdmin();
  useNavToActivePathMapper('home');
  const scrollRef = useRef<HTMLDivElement>(null);
  const homeRooms = useHomeRooms();
  const favouriteRoomIds = useHomeFavouriteRooms();
  // Every room shown in the list; favourites may also come from spaces.
  const rooms = useMemo(
    () => Array.from(new Set([...homeRooms, ...favouriteRoomIds])),
    [homeRooms, favouriteRoomIds]
  );
  const otherRoomIds = useMemo(
    () => homeRooms.filter((roomId) => !favouriteRoomIds.includes(roomId)),
    [homeRooms, favouriteRoomIds]
  );
  const [sortByActivity] = useSetting('roomListByActivity');
  const [showAvatar] = useSetting('roomListShowAvatar');

  const getRoomHeroes = useRoomHeroes();
  const getRoomName = useGetRoomName(getRoomHeroes);
  const getRoomAvatar = useGetRoomAvatar(getRoomHeroes);

  const roomToJoinRule = useObservableValue(ct.roomToJoinRule);
  const roomToNotifications = useRoomsNotifications(rooms, roomToNotificationsAtom);
  const unreadRooms = useRoomsUnread(rooms, unreadRoomsAtom);
  const roomToLatestEvent = useRoomsLatestEvent(rooms);
  const roomToTimeline = useObservableValue(ct.roomToTimeline);

  const notificationPreferences = useRoomsNotificationPreferencesContext();
  const navigate = useNavigate();

  const selectedRoomId = useSelectedRoom();
  const createRoomSelected = useHomeCreateSelected();
  const searchSelected = useHomeSearchSelected();
  const noRoomToDisplay = rooms.length === 0;
  const [closedCategories, setClosedCategories] = useAtom(useClosedNavCategoriesAtom());

  const sortNavRooms = useCallback(
    (list: string[], categoryId: string): string[] => {
      if (closedCategories.has(categoryId)) {
        return Array.from(list)
          .filter((roomId) => {
            if (roomId === selectedRoomId) return true;
            const notification = roomToNotifications.get(roomId);
            const total = getRoomTotalNotifications(notification);
            return total.count > 0 || unreadRooms.has(roomId);
          })
          .sort(factoryRoomIdByActivity(activityTsScope(ct, roomToLatestEvent)));
      }
      if (sortByActivity) {
        return Array.from(list).sort(
          factoryRoomIdByActivity(activityTsScope(ct, roomToLatestEvent))
        );
      }
      return Array.from(list).sort(factoryRoomIdByAtoZ(getRoomName));
    },
    [
      ct,
      getRoomName,
      closedCategories,
      roomToNotifications,
      unreadRooms,
      roomToLatestEvent,
      selectedRoomId,
      sortByActivity,
    ]
  );

  const sortedRooms = useMemo(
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
          showAvatar={showAvatar}
          selected={selected}
          joinRule={roomToJoinRule.get(roomId)}
          linkPath={getHomeRoomPath(ct.roomToAlias.read.get(roomId) ?? roomId)}
          notificationMode={getRoomNotificationMode(notificationPreferences, roomId)}
          notifications={notifications}
          unread={unreadRooms.has(roomId)}
        />
        {timeline && threadNotifications && threadNotifications.size > 0 && (
          <ThreadNavItems
            linkPath={getHomeRoomPath(ct.roomToAlias.read.get(roomId) ?? roomId)}
            roomSelected={selectedRoomId === roomId}
            timeline={timeline}
            threadNotifications={threadNotifications}
          />
        )}
      </>
    );
  };

  const virtualizer = useVirtualizer({
    count: sortedRooms.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 38,
    overscan: 10,
  });

  const handleCategoryClick = useCategoryHandler(setClosedCategories, (categoryId) =>
    closedCategories.has(categoryId)
  );

  return (
    <PageNav>
      <HomeHeader />
      {noRoomToDisplay ? (
        <HomeEmpty />
      ) : (
        <PageNavContent scrollRef={scrollRef}>
          <Box direction="Column" gap="300">
            <NavCategory>
              {isAdmin && (
                <NavItem variant="Background" radii="400" aria-selected={createRoomSelected}>
                  <NavButton onClick={() => navigate(getHomeCreatePath())}>
                    <NavItemContent>
                      <Box as="span" grow="Yes" alignItems="Center" gap="200">
                        <Avatar size="200" radii="400">
                          <Icon src={Icons.Plus} size="100" />
                        </Avatar>
                        <Box as="span" grow="Yes">
                          <Text as="span" size="Inherit" truncate>
                            Create Room
                          </Text>
                        </Box>
                      </Box>
                    </NavItemContent>
                  </NavButton>
                </NavItem>
              )}
              <NavItem variant="Background" radii="400" aria-selected={searchSelected}>
                <NavLink to={getHomeSearchPath()}>
                  <NavItemContent>
                    <Box as="span" grow="Yes" alignItems="Center" gap="200">
                      <Avatar size="200" radii="400">
                        <Icon src={Icons.Search} size="100" filled={searchSelected} />
                      </Avatar>
                      <Box as="span" grow="Yes">
                        <Text as="span" size="Inherit" truncate>
                          Message Search
                        </Text>
                      </Box>
                    </Box>
                  </NavItemContent>
                </NavLink>
              </NavItem>
            </NavCategory>
            {favouriteRoomIds.length > 0 ? (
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
            ) : null}
            {(otherRoomIds.length > 0 || favouriteRoomIds.length === 0) && (
              <NavCategory>
                <NavCategoryHeader>
                  <RoomNavCategoryButton
                    closed={closedCategories.has(DEFAULT_CATEGORY_ID)}
                    data-category-id={DEFAULT_CATEGORY_ID}
                    onClick={handleCategoryClick}
                  >
                    Rooms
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
                      {renderRoom(sortedRooms[vItem.index])}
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
