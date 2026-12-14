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

type RemoteSettings = Record<string, unknown>;

const isSettingsObject = (content: unknown): content is RemoteSettings =>
  typeof content === 'object' && content !== null && Object.keys(content).length > 0;

/** Compares by value; the server may return keys in a different order. */
const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => sameValue((a as RemoteSettings)[key], (b as RemoteSettings)[key]));
};

/** Server copies written by the old fork only have the combined hideActivity switch. */
const migrateRemote = (content: RemoteSettings): RemoteSettings => {
  if (typeof content.hideActivity !== 'boolean') return content;
  const migrated = { ...content };
  if (migrated.sendTypingNotifications === undefined) {
    migrated.sendTypingNotifications = !content.hideActivity;
  }
  if (migrated.sendReadReceipts === undefined) {
    migrated.sendReadReceipts = !content.hideActivity;
  }
  delete migrated.hideActivity;
  return migrated;
};

/** Keys whose value in `next` differs from `prev`. */
const changedKeys = (prev: RemoteSettings, next: RemoteSettings): string[] =>
  Object.keys(next).filter((key) => !sameValue(prev[key], next[key]));

/**
 * Keeps the user's settings in account data, so they survive a logout or a new device.
 *
 * Only settings that changed on the server since we last saw (or wrote) it are applied
 * locally, so the echo of our own write, or an older copy arriving late, never undoes
 * a change made on this device.
 */
export function SettingsSync() {
  const ct = useClient();
  const [settings, setSettings] = useAtom(useSettingsAtom());
  const remote = useAccountData<AccountDataEvent>(SETTINGS_ACCOUNT_DATA_TYPE);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  /** The server copy as we last saw or wrote it; undefined until it has been read. */
  const lastRemoteRef = useRef<RemoteSettings>();
  const loadedRef = useRef(false);

  // Apply settings changed on the server: on first load and when another device changes them.
  useEffect(() => {
    if (remote.pending) return;
    const rawContent = remote.value?.content;
    const local = settingsRef.current;

    if (isSettingsObject(rawContent)) {
      const content = migrateRemote(rawContent);
      const keys = changedKeys(lastRemoteRef.current ?? {}, content);
      lastRemoteRef.current = content;

      const updates = keys.filter((key) => !sameValue(local[key as keyof Settings], content[key]));
      if (updates.length > 0) {
        const merged = { ...local } as RemoteSettings;
        updates.forEach((key) => {
          merged[key] = content[key];
        });
        setSettings(merged as unknown as Settings);
      }
    } else if (lastRemoteRef.current === undefined) {
      // nothing stored on the server yet
      lastRemoteRef.current = {};
    }
    loadedRef.current = true;
  }, [remote, setSettings]);

  // Push local changes once the server copy has been read.
  useEffect(() => {
    if (!loadedRef.current) return undefined;
    if (sameValue(settings, lastRemoteRef.current)) return undefined;

    const timeout = setTimeout(() => {
      const previous = lastRemoteRef.current;
      // our own write coming back from the server is then not seen as a change
      lastRemoteRef.current = settings as unknown as RemoteSettings;
      ct.requestAuthJSON(
        putAccountData({
          pathParams: { userId: ct.session.userId, type: SETTINGS_ACCOUNT_DATA_TYPE },
          body: settings,
        })
      )
        .then((resp) => {
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        })
        .catch((e) => {
          lastRemoteRef.current = previous;
          // eslint-disable-next-line no-console
          console.error('Failed to push settings to server', e);
        });
    }, PUSH_DELAY_MS);

    return () => clearTimeout(timeout);
  }, [ct, settings]);

  return null;
}
