/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useMemo } from 'react';
import { GetRoomMemberMembershipCallback } from './useRoomMembers';
import { JoinRoomMemberObject } from '../../client/storage/collections';
import { useClient } from './useClient';
import { useObservableValuePromise } from './useObservableValue';

const EMPTY_USERS: string[] = [];

/** User ids the server currently reports as online. */
const useOnlineUserIds = (): Set<string> => {
  const ct = useClient();
  const onlinePromise = useMemo(
    () => ct.storage.presence.observableRead.queryIndexKeys('presence', 'online'),
    [ct]
  );
  const online = useObservableValuePromise(onlinePromise).value ?? EMPTY_USERS;
  return useMemo(() => new Set(online), [online]);
};

export const getMembershipFilter = (
  getMembership: GetRoomMemberMembershipCallback,
  onlineUserIds?: Set<string>
) => ({
  filterJoined: (m: JoinRoomMemberObject) => getMembership(m.userId) === 'join',
  filterOnline: (m: JoinRoomMemberObject) =>
    getMembership(m.userId) === 'join' && !!onlineUserIds?.has(m.userId),
  filterInvited: (m: JoinRoomMemberObject) => getMembership(m.userId) === 'invite',
  filterLeaved: (m: JoinRoomMemberObject) =>
    getMembership(m.userId) === 'leave' && m.event.state_key === m.event.sender,
  filterKicked: (m: JoinRoomMemberObject) =>
    getMembership(m.userId) === 'leave' && m.event.state_key !== m.event.sender,
  filterBanned: (m: JoinRoomMemberObject) => getMembership(m.userId) === 'ban',
});

export type MembershipFilterFn = (m: JoinRoomMemberObject) => boolean;

export type MembershipFilterItem = {
  name: string;
  filterFn: MembershipFilterFn;
};

export const useMembershipFilterMenu = (
  getMembership: GetRoomMemberMembershipCallback
): MembershipFilterItem[] => {
  const onlineUserIds = useOnlineUserIds();
  const filterFn = useMemo(
    () => getMembershipFilter(getMembership, onlineUserIds),
    [getMembership, onlineUserIds]
  );

  return useMemo(
    () => [
      {
        name: 'Joined',
        filterFn: filterFn.filterJoined,
      },
      {
        name: 'Online',
        filterFn: filterFn.filterOnline,
      },
      {
        name: 'Invited',
        filterFn: filterFn.filterInvited,
      },
      {
        name: 'Left',
        filterFn: filterFn.filterLeaved,
      },
      {
        name: 'Kicked',
        filterFn: filterFn.filterKicked,
      },
      {
        name: 'Banned',
        filterFn: filterFn.filterBanned,
      },
    ],
    [filterFn]
  );
};

export const useMembershipFilter = (
  index: number,
  membershipFilter: MembershipFilterItem[]
): MembershipFilterItem => {
  const filter = membershipFilter[index] ?? membershipFilter[0];
  return filter;
};
