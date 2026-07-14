/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import { useNavigate } from 'react-router-dom';
import { useSetting } from '../../state/hooks/settings';
import { roomToNotificationsAtom } from '../../state/room/roomToNotifications';
import { notificationPermission, setFavicon, tryNotify } from '../../utils/dom';
import LogoSVG from '../../../../public/res/svg/cinny.svg';
import LogoUnreadSVG from '../../../../public/res/svg/cinny-unread.svg';
import LogoHighlightSVG from '../../../../public/res/svg/cinny-highlight.svg';
import {
  getRoomsTotalNotifications,
  getRoomTotalNotifications,
} from '../../state/hooks/roomNotifications';
import { useClient } from '../../hooks/useClient';
import { getInboxInvitesPath, getInboxNotificationsPath } from '../pathUtils';
import InviteSound from '../../../../public/sound/invite.ogg';
import NotificationSound from '../../../../public/sound/notification.ogg';
import { useSound } from '../../hooks/useSound';
import { addToastAtom } from '../../state/toast';
import { ToastContainer } from '../../components/ToastContainer';
import { useInviteRooms } from '../../hooks/storage/useInviteRooms';
import { useRoomHeroes } from '../../hooks/storage/useRoomHeros';
import { useGetRoomName } from '../../hooks/storage/useGetRoomName';
import { useGetRoomAvatar } from '../../hooks/storage/useGetRoomAvatar';
import { useMediaAuthentication } from '../../hooks/useMediaAuthentication';
import { useSelectedRoom } from '../../hooks/router/useSelectedRoom';
import { mxcToHttp } from '../../../client/mxcToHttp';
import { mDirectAtom } from '../../state/mDirectList';

function SystemEmojiFeature() {
  const [twitterEmoji] = useSetting('twitterEmoji');

  if (twitterEmoji) {
    document.documentElement.style.setProperty('--font-emoji', 'Twemoji');
  } else {
    document.documentElement.style.setProperty('--font-emoji', 'Twemoji_DISABLED');
  }

  return null;
}

function PageZoomFeature() {
  const [pageZoom] = useSetting('pageZoom');

  if (pageZoom === 100) {
    document.documentElement.style.removeProperty('font-size');
  } else {
    document.documentElement.style.setProperty('font-size', `calc(1em * ${pageZoom / 100})`);
  }

  return null;
}

function FaviconUpdater() {
  const roomToNotifications = useAtomValue(roomToNotificationsAtom);

  const notificaitonCount = useMemo(() => {
    const total = getRoomsTotalNotifications(roomToNotifications);
    return total;
  }, [roomToNotifications]);

  useEffect(() => {
    if (notificaitonCount.count > 0) {
      setFavicon(notificaitonCount.highlight ? LogoHighlightSVG : LogoUnreadSVG);
    } else {
      setFavicon(LogoSVG);
    }
  }, [notificaitonCount]);

  return null;
}

function InviteNotifications() {
  const ct = useClient();
  const navigate = useNavigate();

  const { play } = useSound(InviteSound);

  const prevInviteCount = useRef(ct.rooms.invite.read.length);

  const [showNotifications] = useSetting('showNotifications');
  const [notificationSound] = useSetting('isNotificationSounds');

  const notify = useCallback(
    (count: number) => {
      const noti = new window.Notification('Invitation', {
        icon: LogoSVG,
        badge: LogoSVG,
        body: `You have ${count} new invitation request.`,
        silent: true,
      });

      noti.onclick = () => {
        if (!window.closed) navigate(getInboxInvitesPath());
        noti.close();
      };
    },
    [navigate]
  );

  useEffect(() => {
    const handleInvite = (invites: string[]) => {
      const prevCount = prevInviteCount.current;

      if (invites.length > prevCount) {
        if (showNotifications && notificationPermission('granted')) {
          tryNotify(() => notify(invites.length - prevCount));
        }

        if (notificationSound) {
          play();
        }
      }

      prevInviteCount.current = invites.length;
    };
    const unsub = ct.rooms.invite.subscribe(handleInvite);

    return unsub;
  }, [ct, showNotifications, notificationSound, notify, play]);

  return null;
}

function MessageNotifications() {
  const ct = useClient();
  const navigate = useNavigate();
  const notifRef = useRef<Notification>();

  const { play } = useSound(NotificationSound);

  const roomToNotifications = useAtomValue(roomToNotificationsAtom);

  const notifications = useMemo(
    () => getRoomsTotalNotifications(roomToNotifications),
    [roomToNotifications]
  );

  const prevNotificationCount = useRef(notifications.count);

  const [showNotifications] = useSetting('showNotifications');
  const [notificationSound] = useSetting('isNotificationSounds');

  const notify = useCallback(
    (total: number) => {
      const noti = new window.Notification(total === 1 ? 'New message' : `${total} new messages`, {
        icon: LogoSVG,
        badge: LogoSVG,
        body: 'You have unread notifications in Cinny.',
        silent: true,
        tag: 'cinny-messages',
      });

      noti.onclick = () => {
        if (!window.closed) navigate(getInboxNotificationsPath());
        noti.close();
        notifRef.current = undefined;
      };

      notifRef.current?.close();
      notifRef.current = noti;
    },
    [navigate]
  );

  useEffect(() => {
    const previousCount = prevNotificationCount.current;
    if (document.hasFocus()) return;

    if (notifications.count > previousCount) {
      if (notificationSound) {
        play();
      }

      if (showNotifications && notificationPermission('granted')) {
        tryNotify(() => notify(notifications.count));
      }
    }

    prevNotificationCount.current = notifications.count;
  }, [notifications, notificationSound, showNotifications, ct, notify, play]);

  return null;
}

const toAvatarUrl = (baseUrl: string, mxc: string | undefined, authenticated: boolean) =>
  mxc ? mxcToHttp(baseUrl, mxc, authenticated).thumbnail({ width: 96, height: 96 }) : undefined;

/** In-app toast for new direct invitations. */
function InviteToasts() {
  const ct = useClient();
  const navigate = useNavigate();
  const useAuthentication = useMediaAuthentication();
  const [toastNotifications] = useSetting('toastNotifications');
  const addToast = useSetAtom(addToastAtom);
  const invites = useInviteRooms().value;
  const seenRef = useRef<Set<string>>();

  useEffect(() => {
    if (!invites) return;
    const seen = seenRef.current;
    seenRef.current = new Set(invites.map((invite) => invite.roomId));
    // the first list is what was already there when the app loaded
    if (!seen || !toastNotifications) return;

    invites
      .filter((invite) => !seen.has(invite.roomId) && invite.isDirect)
      .forEach((invite) => {
        addToast({
          title: 'New Invitation',
          body: `Invitation from ${invite.senderName}`,
          icon: toAvatarUrl(ct.session.baseUrl, invite.senderAvatar, useAuthentication),
          colorId: invite.senderId,
          fallback: invite.senderName,
          onClick: () => navigate(getInboxInvitesPath()),
        });
      });
  }, [ct, invites, toastNotifications, addToast, navigate, useAuthentication]);

  return null;
}

/** In-app toast for new messages in direct messages and for mentions. */
function MessageToasts() {
  const ct = useClient();
  const navigate = useNavigate();
  const useAuthentication = useMediaAuthentication();
  const [toastNotifications] = useSetting('toastNotifications');
  const addToast = useSetAtom(addToastAtom);
  const roomToNotifications = useAtomValue(roomToNotificationsAtom);
  const mDirects = useAtomValue(mDirectAtom);
  const selectedRoomId = useSelectedRoom();

  const getRoomHeroes = useRoomHeroes();
  const getRoomName = useGetRoomName(getRoomHeroes);
  const getRoomAvatar = useGetRoomAvatar(getRoomHeroes);

  const prevCountsRef = useRef<Map<string, number>>();

  useEffect(() => {
    const prevCounts = prevCountsRef.current;
    const counts = new Map<string, number>();
    roomToNotifications.forEach((n, roomId) => {
      counts.set(roomId, getRoomTotalNotifications(n).count);
    });
    prevCountsRef.current = counts;
    // the first counts are what was already unread when the app loaded
    if (!prevCounts || !toastNotifications) return;

    roomToNotifications.forEach((n, roomId) => {
      const total = getRoomTotalNotifications(n);
      if (total.count <= (prevCounts.get(roomId) ?? 0)) return;
      if (roomId === selectedRoomId && document.hasFocus()) return;

      const isDirect = mDirects.has(roomId);
      if (!isDirect && !total.highlight) return;

      const roomName = getRoomName(roomId) ?? 'Unknown';
      addToast({
        title: roomName,
        body: isDirect ? 'New message' : 'You were mentioned',
        icon: toAvatarUrl(ct.session.baseUrl, getRoomAvatar(roomId), useAuthentication),
        colorId: roomId,
        fallback: roomName,
        onClick: () => navigate(getInboxNotificationsPath()),
      });
    });
  }, [
    ct,
    roomToNotifications,
    toastNotifications,
    mDirects,
    selectedRoomId,
    getRoomName,
    getRoomAvatar,
    addToast,
    navigate,
    useAuthentication,
  ]);

  return null;
}

export function ClientNonUIFeatures() {
  return (
    <>
      <SystemEmojiFeature />
      <PageZoomFeature />
      <FaviconUpdater />
      <InviteNotifications />
      <MessageNotifications />
      <InviteToasts />
      <MessageToasts />
      <ToastContainer />
    </>
  );
}
