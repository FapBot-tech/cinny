import React, { VideoHTMLAttributes, forwardRef, useEffect, useRef } from 'react';
import classNames from 'classnames';
import * as css from './media.css';

// The iframe player has no <video> element, so the forwarded ref is not attached.
export const Video = forwardRef<HTMLVideoElement, VideoHTMLAttributes<HTMLVideoElement>>(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars, no-unused-vars
  ({ className, style, src, controls, autoPlay, loop, muted, ...props }, ref) => {
    const iframeRef = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
      const handler = (msg: MessageEvent) => {
        // every video iframe posts to the same window: only react to our own
        if (msg.source !== iframeRef.current?.contentWindow) return;
        if (msg.data === 'v-loaded') {
          (props as any).onLoadedMetadata?.();
        }
        if (msg.data === 'v-error') {
          (props as any).onError?.();
        }
      };
      window.addEventListener('message', handler);
      return () => window.removeEventListener('message', handler);
    }, [props]);

    const srcDoc = `<html><head><meta name='referrer' content='no-referrer'><style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;}video{display:block;width:100%;height:100%;object-fit:contain;background:#000;}</style></head><body><video ${
      controls ? 'controls' : ''
    } ${autoPlay ? 'autoplay' : ''} ${loop ? 'loop' : ''} ${
      muted ? 'muted' : ''
    } playsinline src='${src}'></video><script>const v=document.querySelector('video');v.onloadedmetadata=()=>window.parent.postMessage('v-loaded','*');v.onerror=()=>window.parent.postMessage('v-error','*');</script></body></html>`;

    return (
      <iframe
        ref={iframeRef}
        title={props.title}
        srcDoc={srcDoc}
        referrerPolicy="no-referrer"
        className={classNames(css.Video, className)}
        style={{
          border: 'none',
          display: 'block',
          ...style,
        }}
      />
    );
  }
);
