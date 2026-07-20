import { useEffect, useRef } from 'react';
import { useAtom } from 'jotai';
import { AccountDataEvent } from 'neurone/lib/api/types';
import { putAccountData } from 'neurone/lib/api/matrix/client/v3/user';
import { Settings } from '../state/settings';
import { useSettingsAtom } from '../state/hooks/settings';
import { useClient } from '../hooks/useClient';
import { useAccountData } from '../hooks/storage/useAccountData';

const SETTINGS_ACCOUNT_DATA_TYPE = 'cinny.settings';
const PUSH_DELAY_MS = 1000;

const isSettingsObject = (content: unknown): content is Partial<Settings> =>
  typeof content === 'object' && content !== null && Object.keys(content).length > 0;

/**
 * Keeps the user's settings in account data, so they survive a logout or a new device.
 * Settings from the server win when they arrive; local changes are pushed afterwards.
 */
export function SettingsSync() {
  const ct = useClient();
  const [settings, setSettings] = useAtom(useSettingsAtom());
  const remote = useAccountData<AccountDataEvent>(SETTINGS_ACCOUNT_DATA_TYPE);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const loadedRef = useRef(false);
  const lastSyncedRef = useRef<string>();

  // Apply settings from the server: on first load and whenever another device changes them.
  useEffect(() => {
    if (remote.pending) return;
    const content = remote.value?.content;
    if (isSettingsObject(content)) {
      const remoteJSON = JSON.stringify(content);
      if (remoteJSON !== lastSyncedRef.current) {
        lastSyncedRef.current = remoteJSON;
        const local = settingsRef.current;
        const merged: Settings = { ...local, ...content };
        if (!loadedRef.current) {
          // privacy switches on this device win until the first sync with the server is done
          merged.sendPresence = local.sendPresence;
          merged.sendTypingNotifications = local.sendTypingNotifications;
          merged.sendReadReceipts = local.sendReadReceipts;
        }
        if (JSON.stringify(merged) !== JSON.stringify(local)) setSettings(merged);
      }
    }
    loadedRef.current = true;
  }, [remote, setSettings]);

  // Push local changes once the server copy has been read.
  useEffect(() => {
    if (!loadedRef.current) return undefined;
    const localJSON = JSON.stringify(settings);
    if (localJSON === lastSyncedRef.current) return undefined;

    const timeout = setTimeout(() => {
      lastSyncedRef.current = localJSON;
      ct.requestAuthJSON(
        putAccountData({
          pathParams: { userId: ct.session.userId, type: SETTINGS_ACCOUNT_DATA_TYPE },
          body: settings,
        })
      ).catch((e) => {
        lastSyncedRef.current = undefined;
        // eslint-disable-next-line no-console
        console.error('Failed to push settings to server', e);
      });
    }, PUSH_DELAY_MS);

    return () => clearTimeout(timeout);
  }, [ct, settings]);

  return null;
}
