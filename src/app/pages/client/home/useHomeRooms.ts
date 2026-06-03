/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useMemo } from 'react';
import { useAtomValue } from 'jotai';
import { mDirectAtom } from '../../../state/mDirectList';
import { roomToParentsAtom } from '../../../state/room/roomToParents';
import { allRoomsAtom } from '../../../state/room-list/roomList';
import { useOrphanRooms } from '../../../state/hooks/roomList';
import { useClient } from '../../../hooks/useClient';
import { useFavouriteRooms } from '../../../hooks/useFavouriteRooms';
import { useObservableValue } from '../../../hooks/useObservableValue';

export const useHomeRooms = () => {
  const ct = useClient();
  const mDirects = useAtomValue(mDirectAtom);
  const roomToParents = useAtomValue(roomToParentsAtom);
  const rooms = useOrphanRooms(ct, allRoomsAtom, mDirects, roomToParents);
  return rooms;
};

/**
 * Favourite rooms shown in Home: any joined favourite that is not a direct
 * message or a space, including rooms that belong to a space.
 */
export const useHomeFavouriteRooms = (): string[] => {
  const ct = useClient();
  const allRooms = useAtomValue(allRoomsAtom);
  const mDirects = useAtomValue(mDirectAtom);
  const spaceRooms = useObservableValue(ct.spaceRooms);
  const favouriteRooms = useFavouriteRooms();

  return useMemo(
    () =>
      allRooms.filter(
        (roomId) => favouriteRooms.has(roomId) && !mDirects.has(roomId) && !spaceRooms.has(roomId)
      ),
    [allRooms, favouriteRooms, mDirects, spaceRooms]
  );
};
