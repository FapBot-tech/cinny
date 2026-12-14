/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { Box, Button, config, Icon, Icons, Text } from 'folds';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ObjectReader } from 'neurone/lib/utils';
import Linkify from 'linkify-react';
import { LINKIFY_OPTS } from '../../plugins/react-custom-html-parser';
import {
  UserHero,
  UserHeroAvatar,
  UserHeroBiography,
  UserHeroCover,
  UserHeroName,
  UserTimezone,
} from './UserHero';
import { getMxIdLocalPart, getMxIdServer } from '../../utils/matrix';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import {
  PowerLevelsContextProvider,
  usePowerLevels,
  usePowerLevelsState,
} from '../../hooks/usePowerLevels';
import { useRoom } from '../../hooks/useRoom';
import { useUserPresence } from '../../hooks/useUserPresence';
import {
  ActivityChip,
  IgnoredUserAlert,
  MutualRoomsChip,
  ServerChip,
  ShareChip,
} from './UserChips';
import { useCloseUserRoomProfile } from '../../state/hooks/userRoomProfile';
import { PowerChip } from './PowerChip';
import { UserInviteAlert, UserBanAlert, UserKickAlert, OptionsButton } from './UserModeration';
import { useIgnoredUsers } from '../../hooks/useIgnoredUsers';
import { Membership } from '../../../types/matrix/room';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useRoomPermissions } from '../../hooks/useRoomPermissions';
import { useMemberPowerCompare } from '../../hooks/useMemberPowerCompare';
import { CreatorChip } from './CreatorChip';
import { getDirectCreatePath, getDirectRoomPath, withSearchParam } from '../../pages/pathUtils';
import { DirectCreateSearchParams } from '../../pages/paths';
import { useRoomMember } from '../../hooks/useRoomMember';
import { mxcToHttp } from '../../../client/mxcToHttp';
import { useClient } from '../../hooks/useClient';
import {
  PowerLevelTagsContextProvider,
  usePowerLevelTags,
  usePowerLevelTagsState,
} from '../../hooks/usePowerLevelTags';
import { useUserProfile } from '../../hooks/useUserProfile';
import { getGenderIcon } from '../../utils/gender';
import { useObservableValue } from '../../hooks/useObservableValue';
import { useAllJoinedRoomsSet } from '../../hooks/useAllJoinedRoomsSet';

type UserRoomProfileProps = {
  userId: string;
};
export function UserRoomProfile({ userId }: UserRoomProfileProps) {
  const ct = useClient();
  const useAuthentication = useMediaAuthentication();
  const navigate = useNavigate();
  const closeUserRoomProfile = useCloseUserRoomProfile();
  const ignoredUsers = useIgnoredUsers();
  const ignored = ignoredUsers.includes(userId);

  const roomId = useRoom();
  const stateObjResult = usePowerLevelsState(roomId);
  const powerLevels = usePowerLevels(stateObjResult.value);
  const creators = useRoomCreators(roomId);
  const powerLevelTagsResult = usePowerLevelTagsState(roomId);
  const powerLevelTags = usePowerLevelTags(powerLevels, powerLevelTagsResult.value);

  const permissions = useRoomPermissions(creators, powerLevels);
  const { hasMorePower } = useMemberPowerCompare(creators, powerLevels);

  const myUserId = ct.session.userId;
  const creator = creators?.has(userId);

  const canKickUser = permissions.action('kick', myUserId) && hasMorePower(myUserId, userId);
  const canBanUser = permissions.action('ban', myUserId) && hasMorePower(myUserId, userId);
  const canUnban = permissions.action('ban', myUserId);
  const canInvite = permissions.action('invite', myUserId);

  const { memberEventResult, getMembership, getName, getAvatar } = useRoomMember(roomId, userId);

  const membership = getMembership();

  const server = getMxIdServer(userId);
  const displayName = getName();
  const avatarMxc = getAvatar();
  const avatarUrl = avatarMxc
    ? mxcToHttp(ct.session.baseUrl, avatarMxc, useAuthentication).url()
    : undefined;

  const presence = useUserPresence(userId);
  const profile = useUserProfile(userId);

  const bannerUrl = profile?.bannerUrl
    ? mxcToHttp(ct.session.baseUrl, profile.bannerUrl, useAuthentication).url()
    : profile && avatarUrl;

  const genderId = profile?.gender;
  const gender = genderId
    ? genderId.charAt(0).toUpperCase() + genderId.slice(1).replace(/-/g, ' ')
    : undefined;
  const aboutMe = profile?.aboutMe;

  const directRoomToUser = useObservableValue(ct.directRoomToUser);
  const joinedRooms = useAllJoinedRoomsSet();

  const handleMessage = () => {
    closeUserRoomProfile();

    // Reuse an existing direct message instead of starting a new one.
    const dmRoomId = Array.from(directRoomToUser).find(
      ([rId, dmUserId]) => dmUserId === userId && joinedRooms.has(rId)
    )?.[0];
    if (dmRoomId) {
      navigate(getDirectRoomPath(dmRoomId));
      return;
    }

    const directSearchParam: DirectCreateSearchParams = {
      userId,
    };
    navigate(withSearchParam(getDirectCreatePath(), directSearchParam));
  };

  return (
    <PowerLevelsContextProvider value={powerLevels}>
      <PowerLevelTagsContextProvider value={powerLevelTags}>
        <Box direction="Column">
          <UserHero>
            <UserHeroCover
              userId={userId}
              avatarUrl={avatarUrl}
              bannerUrl={bannerUrl}
              hasStatus={!!presence?.status}
            />
            <UserHeroAvatar
              userId={userId}
              avatarUrl={avatarUrl}
              presence={presence && presence.lastActiveTs !== 0 ? presence : undefined}
            />
          </UserHero>
          <Box direction="Column" gap="500" style={{ padding: config.space.S400 }}>
            <Box direction="Column" gap="400">
              <Box alignItems="Start" gap="200" grow="Yes">
                <UserHeroName
                  displayName={displayName}
                  userId={userId}
                  pronouns={profile?.pronouns}
                />
                {userId !== myUserId && (
                  <OptionsButton
                    userId={userId}
                    canInvite={canInvite && membership === 'leave'}
                    canKick={canKickUser && membership === 'join'}
                    canBan={canBanUser && membership !== 'ban'}
                  />
                )}
              </Box>
              {gender && genderId && (
                <Box alignItems="Center" gap="100">
                  <Icon size="50" src={getGenderIcon(genderId)} />
                  <Text size="T200" priority="300">
                    {gender}
                  </Text>
                </Box>
              )}
              {aboutMe && (
                <Text
                  size="T200"
                  priority="300"
                  style={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}
                >
                  <Linkify options={LINKIFY_OPTS}>{aboutMe}</Linkify>
                </Text>
              )}
              {profile?.biography ? <UserHeroBiography bio={profile.biography} /> : null}
              {profile?.timezone && <UserTimezone timezone={profile.timezone} />}
              <Box alignItems="Center" gap="200" wrap="Wrap">
                {server && <ServerChip server={server} />}
                <ShareChip userId={userId} />
                {creator ? <CreatorChip /> : <PowerChip userId={userId} />}
                {userId !== myUserId && <MutualRoomsChip userId={userId} />}
                <ActivityChip userId={userId} />
              </Box>
            </Box>
            {ignored && <IgnoredUserAlert />}
            {memberEventResult.value && membership === Membership.Ban && (
              <UserBanAlert
                userId={userId}
                reason={ObjectReader.string(memberEventResult.value.event.content, 'reason')}
                canUnban={canUnban}
                bannedBy={memberEventResult.value.event.sender}
                ts={memberEventResult.value.event.origin_server_ts}
              />
            )}
            {memberEventResult.value &&
              membership === Membership.Leave &&
              memberEventResult.value.event.sender !== userId && (
                <UserKickAlert
                  reason={ObjectReader.string(memberEventResult.value.event.content, 'reason')}
                  kickedBy={memberEventResult.value.event.sender}
                  ts={memberEventResult.value.event.origin_server_ts}
                />
              )}
            {memberEventResult.value && membership === Membership.Invite && (
              <UserInviteAlert
                userId={userId}
                reason={ObjectReader.string(memberEventResult.value.event.content, 'reason')}
                canKick={canKickUser}
                invitedBy={memberEventResult.value.event.sender}
                ts={memberEventResult.value.event.origin_server_ts}
              />
            )}
            {userId !== myUserId && (
              <Box direction="Row" gap="200">
                <Button
                  style={{ flexGrow: 1 }}
                  size="300"
                  variant="Primary"
                  fill="Solid"
                  radii="300"
                  before={<Icon size="50" src={Icons.Message} />}
                  onClick={handleMessage}
                >
                  <Text size="B300">Message</Text>
                </Button>
                {canKickUser && (
                  <Button
                    as="a"
                    href={`https://moderation.faprealm.com/chat_user/${encodeURIComponent(
                      getMxIdLocalPart(userId) ?? userId
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    size="300"
                    variant="Secondary"
                    fill="Soft"
                    radii="300"
                    after={<Icon size="50" src={Icons.External} />}
                  >
                    <Text size="B300">FapBot</Text>
                  </Button>
                )}
              </Box>
            )}
          </Box>
        </Box>
      </PowerLevelTagsContextProvider>
    </PowerLevelsContextProvider>
  );
}
