import { useCallback, useMemo } from 'react';
import { deleteRoomTag, putRoomTag } from 'neurone/lib/api/matrix/client/v3/user';
import { parseMatrixResp, printMatrixError } from 'neurone/lib/matrix-request';
import { RoomTagContent } from 'neurone/lib/api/types';
import { useClient } from './useClient';
import { useObservableValuePromise } from './useObservableValue';
import { JoinAccountDataObject } from '../../client/storage/collections';

const ROOM_TAG_EVENT = 'm.tag';
export const FAVOURITE_TAG = 'm.favourite';

const EMPTY_TAG_EVENTS: JoinAccountDataObject[] = [];

const hasFavouriteTag = (obj: JoinAccountDataObject): boolean => {
  const { tags } = obj.event.content as { tags?: unknown };
  return typeof tags === 'object' && tags !== null && FAVOURITE_TAG in tags;
};

/** Joined rooms the user tagged as favourite (m.favourite room tag). */
export const useFavouriteRooms = (): Set<string> => {
  const ct = useClient();
  const tagEventsPromise = useMemo(
    () => ct.storage.joinAccountData.observableRead.queryIndex('type', ROOM_TAG_EVENT),
    [ct]
  );
  const tagEvents = useObservableValuePromise(tagEventsPromise).value ?? EMPTY_TAG_EVENTS;

  return useMemo(
    () => new Set(tagEvents.filter(hasFavouriteTag).map((obj) => obj.roomId)),
    [tagEvents]
  );
};

export const useSetFavouriteRoom = () => {
  const ct = useClient();

  return useCallback(
    async (roomId: string, favourite: boolean) => {
      const pathParams = { userId: ct.session.userId, roomId, tag: FAVOURITE_TAG };
      const resp = await ct.requestAuthJSON(
        favourite
          ? putRoomTag({ pathParams, body: {} as RoomTagContent })
          : deleteRoomTag({ pathParams })
      );
      const [err] = await parseMatrixResp(resp);
      if (err) throw new Error(printMatrixError(err));
    },
    [ct]
  );
};
