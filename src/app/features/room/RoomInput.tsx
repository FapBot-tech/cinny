/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, {
  KeyboardEventHandler,
  RefObject,
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useAtom } from 'jotai';
import { isKeyHotkey } from 'is-hotkey';
import { ReactEditor } from 'slate-react';
import { Editor } from 'slate';
import {
  Box,
  Checkbox,
  Icon,
  IconButton,
  Icons,
  Line,
  PopOut,
  Scroll,
  Text,
  color,
  config,
} from 'folds';
import { useAccountSuspended } from '../../hooks/useAccountSuspended';
import { useIsAdmin } from '../../hooks/useIsAdmin';

import {
  CustomEditor,
  Toolbar,
  AUTOCOMPLETE_PREFIXES,
  AutocompletePrefix,
  AutocompleteQuery,
  getAutocompleteQuery,
  getPrevWordRange,
  resetEditor,
  RoomMentionAutocomplete,
  UserMentionAutocomplete,
  EmoticonAutocomplete,
  createEmoticonElement,
  moveCursor,
  resetEditorHistory,
  isEmptyEditor,
} from '../../components/editor';
import { EmojiBoard, EmojiBoardTab } from '../../components/emoji-board';
import { UseStateProvider } from '../../components/UseStateProvider';
import { useTypingStatusUpdater } from '../../hooks/useTypingStatusUpdater';
import {
  composerToDraftAtom,
  getComposerId,
  composerToReplyDraftAtom,
  UploadItem,
} from '../../state/room/roomInputDrafts';
import { UploadCardRenderer } from '../../components/upload-card';
import {
  UploadBoard,
  UploadBoardContent,
  UploadBoardHeader,
  UploadBoardImperativeHandlers,
} from '../../components/upload-board';
import { useSetting } from '../../state/hooks/settings';
import { CommandAutocomplete } from './CommandAutocomplete';
import { useCommands } from '../../hooks/useCommands';
import { mobileOrTablet } from '../../utils/user-agent';
import { useElementSizeObserver } from '../../hooks/useElementSizeObserver';
import { useImagePackRooms } from '../../hooks/useImagePackRooms';
import { usePowerLevelsContext } from '../../hooks/usePowerLevels';
import colorMXID from '../../../util/colorMXID';
import { useIsDirectRoom, useRoom } from '../../hooks/useRoom';
import { useAccessiblePowerTagColors, useGetMemberPowerTag } from '../../hooks/useMemberPowerTag';
import { useRoomCreators } from '../../hooks/useRoomCreators';
import { useTheme } from '../../hooks/useTheme';
import { useRoomCreatorsTag } from '../../hooks/useRoomCreatorsTag';
import { usePowerLevelTagsContext } from '../../hooks/usePowerLevelTags';
import { useComposingCheck } from '../../hooks/useComposingCheck';
import {
  useSendMessage,
  useSendStickerMessage,
  useSendUploadMessage,
  ReplyToData,
} from './hooks/useSendMessage';
import { useRoomMembersAPI } from '../../hooks/useRoomMembers';
import { FileDropDialog } from './FileDropDialog';
import { useUploadItemPicker } from './hooks/useUploadItemPicker';
import { useUploadItems } from './hooks/useUploadItems';
import { useUploadsAtom } from './hooks/useUploadsAtom';
import { useObservableValue } from '../../hooks/useObservableValue';
import { useClient } from '../../hooks/useClient';
import { UploadSuccess } from '../../state/upload';

interface RoomInputProps {
  editor: Editor;
  fileDropContainerRef: RefObject<HTMLElement>;
  threadId?: string;
}
export const RoomInput = forwardRef<HTMLDivElement, RoomInputProps>(
  ({ editor, fileDropContainerRef, threadId }, ref) => {
    const ct = useClient();
    const roomId = useRoom();
    const encryptedRooms = useObservableValue(ct.encryptedRooms);

    const [enterForNewline] = useSetting('enterForNewline');
    const [sendTypingNotifications] = useSetting('sendTypingNotifications');
    const [legacyUsernameColor] = useSetting('legacyUsernameColor');
    const [ping, setPing] = useState(true);

    const direct = useIsDirectRoom();
    const commands = useCommands();
    const emojiBtnRef = useRef<HTMLButtonElement>(null);
    const powerLevels = usePowerLevelsContext();
    const creators = useRoomCreators(roomId);
    const memberAPI = useRoomMembersAPI();

    const composerId = getComposerId(roomId, threadId);
    const [draft, setDraft] = useAtom(composerToDraftAtom(composerId));
    const [replyDraft, setReplyDraft] = useAtom(composerToReplyDraftAtom(composerId));
    const replyUserID = replyDraft?.userId;

    const powerLevelTags = usePowerLevelTagsContext();
    const creatorsTag = useRoomCreatorsTag();
    const getMemberPowerTag = useGetMemberPowerTag(creators, powerLevels);
    const theme = useTheme();
    const accessibleTagColors = useAccessiblePowerTagColors(
      theme.kind,
      creatorsTag,
      powerLevelTags
    );

    const replyPowerTag = replyUserID ? getMemberPowerTag(replyUserID) : undefined;
    const replyPowerColor = replyPowerTag?.color
      ? accessibleTagColors.get(replyPowerTag.color)
      : undefined;
    const replyUsernameColor =
      legacyUsernameColor || direct ? colorMXID(replyUserID ?? '') : replyPowerColor;

    const [uploadBoard, setUploadBoard] = useState(true);
    const { uploadItems, addUploadItems, removeUploadItem, updateUploadMetadata, dropUploads } =
      useUploadItems(threadId);
    useEffect(() => setUploadBoard(true), [uploadItems]); // open upload board so items start uploading in UploadCard
    // File uploads are blocked in direct messages, except for admins
    const isAdmin = useIsAdmin();
    const uploadsBlocked = direct && !isAdmin;
    const { pickFile, handlePaste, dropZoneVisible } = useUploadItemPicker(
      fileDropContainerRef,
      addUploadItems,
      uploadsBlocked
    );

    const uploadsAtom = useUploadsAtom(uploadItems);
    const uploadBoardHandlers = useRef<UploadBoardImperativeHandlers>();

    const imagePackRooms: string[] = useImagePackRooms(roomId);

    const [toolbar, setToolbar] = useSetting(threadId ? 'threadEditorToolbar' : 'editorToolbar');
    const [autocompleteQuery, setAutocompleteQuery] =
      useState<AutocompleteQuery<AutocompletePrefix>>();

    const sendTypingStatus = useTypingStatusUpdater(roomId);

    const [, setHideStickerBtn] = useState(threadId || document.body.clientWidth < 500);

    const isComposing = useComposingCheck();
    const isSuspended = useAccountSuspended();

    const sendMessage = useSendMessage(editor, commands, threadId);
    const sendSticker = useSendStickerMessage(threadId);
    const sendUploadMessage = useSendUploadMessage(dropUploads, threadId);

    useElementSizeObserver(
      useCallback(() => fileDropContainerRef.current, [fileDropContainerRef]),
      useCallback((width) => setHideStickerBtn(threadId || width < 500), [threadId])
    );

    useEffect(
      () => () => {
        if (!isEmptyEditor(editor)) {
          const parsedDraft = JSON.parse(JSON.stringify(editor.children));
          setDraft(parsedDraft);
        } else {
          setDraft(undefined);
        }
        resetEditor(editor);
        resetEditorHistory(editor);
      },
      [roomId, editor, setDraft]
    );

    const getReplyTo = useCallback(
      (): ReplyToData | undefined =>
        replyDraft
          ? {
              userId: replyDraft.userId,
              eventId: replyDraft.eventId,
              ping,
            }
          : undefined,
      [replyDraft, ping]
    );

    // When files are sent without a text message, the reply goes on the first file.
    const sendUploads = useCallback(
      async (items: UploadItem[], uploads: UploadSuccess[]) => {
        const replyTo = isEmptyEditor(editor) ? getReplyTo() : undefined;
        if (replyTo) setReplyDraft(undefined);
        await sendUploadMessage(items, uploads, replyTo);
      },
      [editor, getReplyTo, setReplyDraft, sendUploadMessage]
    );

    const handleStickerSelect = useCallback(
      (mxc: string, shortcode: string, label: string) => {
        const replyTo = getReplyTo();
        if (replyTo) setReplyDraft(undefined);
        sendSticker(mxc, shortcode, label, replyTo);
      },
      [getReplyTo, setReplyDraft, sendSticker]
    );

    const submit = useCallback(() => {
      uploadBoardHandlers.current?.handleSend();

      sendMessage(
        replyDraft
          ? {
              userId: replyDraft.userId,
              eventId: replyDraft.eventId,
              ping,
            }
          : undefined
      );

      resetEditor(editor);
      resetEditorHistory(editor);
      setReplyDraft(undefined);
      sendTypingStatus(false);
    }, [editor, replyDraft, ping, sendTypingStatus, setReplyDraft, sendMessage]);

    const handleKeyDown: KeyboardEventHandler = useCallback(
      (evt) => {
        if (
          (isKeyHotkey('mod+enter', evt) || (!enterForNewline && isKeyHotkey('enter', evt))) &&
          !isComposing(evt)
        ) {
          evt.preventDefault();
          submit();
        }
        if (isKeyHotkey('escape', evt)) {
          evt.preventDefault();
          if (autocompleteQuery) {
            setAutocompleteQuery(undefined);
            return;
          }
          if (replyDraft) {
            setReplyDraft(undefined);
            return;
          }
          ReactEditor.blur(editor);
        }
      },
      [editor, submit, replyDraft, setReplyDraft, enterForNewline, autocompleteQuery, isComposing]
    );

    const handleKeyUp: KeyboardEventHandler = useCallback(
      (evt) => {
        if (isKeyHotkey('escape', evt)) {
          evt.preventDefault();
          return;
        }

        if (sendTypingNotifications) {
          sendTypingStatus(!isEmptyEditor(editor));
        }

        const prevWordRange = getPrevWordRange(editor);
        const query = prevWordRange
          ? getAutocompleteQuery<AutocompletePrefix>(editor, prevWordRange, AUTOCOMPLETE_PREFIXES)
          : undefined;
        setAutocompleteQuery(query);
      },
      [editor, sendTypingStatus, sendTypingNotifications]
    );

    const handleCloseAutocomplete = useCallback(() => {
      setAutocompleteQuery(undefined);
      ReactEditor.focus(editor);
    }, [editor]);

    const handleEmoticonSelect = (key: string, shortcode: string) => {
      editor.insertNode(createEmoticonElement(key, shortcode));
      moveCursor(editor);
    };

    if (isSuspended) {
      return (
        <div ref={ref}>
          <Box
            style={{ padding: config.space.S400, backgroundColor: color.Critical.Container }}
            alignItems="Center"
            justifyContent="Center"
            direction="Column"
            gap="200"
          >
            <Text style={{ color: color.Critical.Main }} size="H4">
              Your account has been suspended.
            </Text>
            <Text size="B400">
              Please check the{' '}
              <a
                href="https://moderation.faprealm.com/rules"
                target="_blank"
                rel="noreferrer"
                style={{ color: color.Critical.Main, textDecoration: 'underline' }}
              >
                guidelines
              </a>
              .
            </Text>
          </Box>
        </div>
      );
    }

    return (
      <div ref={ref}>
        {uploadItems.length > 0 && (
          <UploadBoard
            header={
              <UploadBoardHeader
                open={uploadBoard}
                onToggle={() => setUploadBoard(!uploadBoard)}
                uploadItems={uploadItems}
                uploadsAtom={uploadsAtom}
                onSend={sendUploads}
                imperativeHandlerRef={uploadBoardHandlers}
                onCancel={dropUploads}
              />
            }
          >
            {uploadBoard && (
              <Scroll size="300" hideTrack visibility="Hover">
                <UploadBoardContent>
                  {Array.from(uploadItems)
                    .reverse()
                    .map((fileItem, index) => (
                      <UploadCardRenderer
                        // eslint-disable-next-line react/no-array-index-key
                        key={index}
                        isEncrypted={!!fileItem.encInfo}
                        fileItem={fileItem}
                        setMetadata={updateUploadMetadata}
                        onRemove={removeUploadItem}
                      />
                    ))}
                </UploadBoardContent>
              </Scroll>
            )}
          </UploadBoard>
        )}
        <FileDropDialog visible={dropZoneVisible} />
        {autocompleteQuery?.prefix === AutocompletePrefix.RoomMention && (
          <RoomMentionAutocomplete
            roomId={roomId}
            editor={editor}
            query={autocompleteQuery}
            requestClose={handleCloseAutocomplete}
          />
        )}
        {autocompleteQuery?.prefix === AutocompletePrefix.UserMention && (
          <UserMentionAutocomplete
            roomId={roomId}
            editor={editor}
            query={autocompleteQuery}
            requestClose={handleCloseAutocomplete}
          />
        )}
        {autocompleteQuery?.prefix === AutocompletePrefix.Emoticon && (
          <EmoticonAutocomplete
            imagePackRooms={imagePackRooms}
            editor={editor}
            query={autocompleteQuery}
            requestClose={handleCloseAutocomplete}
          />
        )}
        {autocompleteQuery?.prefix === AutocompletePrefix.Command && (
          <CommandAutocomplete
            commands={commands}
            editor={editor}
            query={autocompleteQuery}
            requestClose={handleCloseAutocomplete}
          />
        )}
        <CustomEditor
          editor={editor}
          initialValue={draft}
          placeholder={
            encryptedRooms.has(roomId) ? 'Send an encrypted message...' : 'Send a message...'
          }
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onPaste={handlePaste}
          top={
            replyDraft && (
              <div>
                <Box
                  alignItems="Center"
                  gap="300"
                  style={{ padding: `${config.space.S200} ${config.space.S300} 0` }}
                >
                  <IconButton
                    onClick={() => setReplyDraft(undefined)}
                    variant="SurfaceVariant"
                    size="300"
                    radii="300"
                  >
                    <Icon src={Icons.Cross} size="50" />
                  </IconButton>
                  <Box grow="Yes" direction="Row" gap="200" alignItems="Center">
                    <Text size="T300" truncate>
                      Reply{' '}
                      <strong style={{ color: replyUsernameColor }}>
                        @{memberAPI.getName(replyDraft.userId)}
                      </strong>
                    </Text>
                  </Box>
                  <Box alignItems="Center" shrink="No" gap="100">
                    <Text as="label" size="T200">
                      Ping:
                    </Text>
                    <Checkbox
                      checked={ping}
                      onClick={() => setPing(!ping)}
                      variant="Success"
                      size="100"
                    />
                  </Box>
                </Box>
              </div>
            )
          }
          before={
            !uploadsBlocked && (
              <IconButton
                onClick={() => pickFile('*')}
                variant="SurfaceVariant"
                size="300"
                radii="300"
              >
                <Icon src={Icons.PlusCircle} />
              </IconButton>
            )
          }
          after={
            <>
              <IconButton
                variant="SurfaceVariant"
                size="300"
                radii="300"
                onClick={() => setToolbar(!toolbar)}
              >
                <Icon src={toolbar ? Icons.AlphabetUnderline : Icons.Alphabet} />
              </IconButton>
              <UseStateProvider initial={undefined}>
                {(emojiBoardTab: EmojiBoardTab | undefined, setEmojiBoardTab) => (
                  <PopOut
                    offset={16}
                    alignOffset={-44}
                    position="Top"
                    align="End"
                    anchor={
                      emojiBoardTab === undefined
                        ? undefined
                        : emojiBtnRef.current?.getBoundingClientRect() ?? undefined
                    }
                    content={
                      <EmojiBoard
                        tab={emojiBoardTab}
                        onTabChange={setEmojiBoardTab}
                        imagePackRooms={imagePackRooms}
                        returnFocusOnDeactivate={false}
                        onEmojiSelect={handleEmoticonSelect}
                        onCustomEmojiSelect={handleEmoticonSelect}
                        onStickerSelect={handleStickerSelect}
                        requestClose={() => {
                          setEmojiBoardTab((t) => {
                            if (t) {
                              if (!mobileOrTablet()) ReactEditor.focus(editor);
                              return undefined;
                            }
                            return t;
                          });
                        }}
                      />
                    }
                  >
                    {false && (
                      <IconButton
                        aria-pressed={emojiBoardTab === EmojiBoardTab.Sticker}
                        onClick={() => setEmojiBoardTab(EmojiBoardTab.Sticker)}
                        variant="SurfaceVariant"
                        size="300"
                        radii="300"
                      >
                        <Icon
                          src={Icons.Sticker}
                          filled={emojiBoardTab === EmojiBoardTab.Sticker}
                        />
                      </IconButton>
                    )}
                    <IconButton
                      ref={emojiBtnRef}
                      aria-pressed={!!emojiBoardTab}
                      onClick={() => setEmojiBoardTab(EmojiBoardTab.Emoji)}
                      variant="SurfaceVariant"
                      size="300"
                      radii="300"
                    >
                      <Icon src={Icons.Smile} filled={!!emojiBoardTab} />
                    </IconButton>
                  </PopOut>
                )}
              </UseStateProvider>
              <IconButton onClick={submit} variant="SurfaceVariant" size="300" radii="300">
                <Icon src={Icons.Send} />
              </IconButton>
            </>
          }
          bottom={
            toolbar && (
              <div>
                <Line variant="SurfaceVariant" size="300" />
                <Toolbar />
              </div>
            )
          }
        />
      </div>
    );
  }
);
