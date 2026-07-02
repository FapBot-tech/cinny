/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { ObservableValue } from 'neurone/lib/utils/observable';
import { MessageEventWithoutRoomId } from 'neurone/lib/api/types';
import { EventSenderError, EventSenderSuccess, LocalEventSender } from './LocalEventSender';
import { randomStr } from '../../../app/utils/common';
import { rUnsigned } from '../../reader';

/**
 * The homeserver rejects some events (e.g. file uploads in direct messages)
 * with a 403 "file sharing is disabled" error. Those can never succeed on
 * retry, so the local echo is dropped instead of being shown as failed.
 */
const isFileSharingDisabledError = (state: unknown): boolean =>
  state instanceof EventSenderError &&
  state.error?.status === 403 &&
  !!state.error.data?.error?.toLowerCase().includes('file sharing is disabled');

export class LocalEventOutbox {
  private readonly publishKey = randomStr();

  public readonly senders: ObservableValue<readonly LocalEventSender[]>;

  constructor() {
    this.senders = new ObservableValue([], this.publishKey);
  }

  private get items(): readonly LocalEventSender[] {
    return this.senders.read;
  }

  public add(sender: LocalEventSender): LocalEventSender {
    const n = this.items.filter((s) => s !== sender);
    n.push(sender);
    this.senders.publish(this.publishKey, n);

    const unsubscribe = sender.state.subscribe((state) => {
      if (isFileSharingDisabledError(state)) {
        unsubscribe();
        this.remove(sender);
      }
    });

    return sender;
  }

  public remove(sender: LocalEventSender): void {
    const index = this.items.indexOf(sender);

    if (index === -1) {
      return;
    }

    const n = this.items.filter((s) => s !== sender);
    this.senders.publish(this.publishKey, n);
  }

  public handleRemoteEcho(events: MessageEventWithoutRoomId[]): void {
    const waitingSenders = this.items.filter((sender) => {
      const { txnId } = sender.localEvent;
      const eventId =
        sender.state.read instanceof EventSenderSuccess ? sender.state.read.eventId : undefined;

      const received = events.some(
        (event) => rUnsigned.transactionId(event.unsigned) === txnId || event.event_id === eventId
      );

      return !received;
    });

    if (waitingSenders.length === this.items.length) {
      return;
    }
    this.senders.publish(this.publishKey, waitingSenders);
  }
}
