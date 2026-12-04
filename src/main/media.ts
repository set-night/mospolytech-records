import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { protocol } from 'electron';
import { MEDIA_SCHEME } from '@shared/api';
import { insideFolder, recordingInfo } from './recordings/library';

const TYPES: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska' };

/** Must run before `app.ready`: the player needs seeking (Range) and streaming. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

/**
 * The inclusive byte range a `Range` header asks for in a file of `size` bytes:
 * `null` to send the whole file, `'unsatisfiable'` for a range outside it.
 */
export function byteRange(header: string | null, size: number): { start: number; end: number } | 'unsatisfiable' | null {
  const range = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '');
  if (!range || (!range[1] && !range[2]) || size === 0) return null;
  // `bytes=-500` is the last 500 bytes.
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  return start >= size || start > end ? 'unsatisfiable' : { start, end };
}

/** The file a `media://recording/<file>` URL points to, if it is a recording in `folder`. */
export function mediaFile(folder: string, requestUrl: string): string | null {
  try {
    const url = new URL(requestUrl);
    return url.protocol === `${MEDIA_SCHEME}:` && url.host === 'recording'
      ? insideFolder(folder, decodeURIComponent(url.pathname.slice(1)))
      : null;
  } catch {
    // Not a URL or a broken percent-escape.
    return null;
  }
}

/** Serves `media://recording/<file>` from the recordings folder only. */
export async function serveMedia(folder: string, request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  const path = mediaFile(folder, request.url);
  if (!path) return new Response(null, { status: 403 });
  const info = await recordingInfo(path);
  if (!info) return new Response(null, { status: 404 });
  // Open the actual file once, keeping range metadata and streamed bytes on the same descriptor.
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
  const file = await open(path, flags).catch(() => null);
  if (!file) return new Response(null, { status: 404 });
  let streaming = false;
  try {
    const opened = await file.stat();
    if (!opened.isFile() || opened.ino !== info.ino || opened.dev !== info.dev) {
      return new Response(null, { status: 404 });
    }
    const size = opened.size;
    const range = request.method === 'GET' ? byteRange(request.headers.get('range'), size) : null;
    if (range === 'unsatisfiable') {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    }
    const headers = new Headers({
      'content-type': TYPES[extname(path).slice(1).toLowerCase()] ?? 'application/octet-stream',
      'content-length': String(range ? range.end - range.start + 1 : size),
      'accept-ranges': 'bytes',
    });
    if (range) headers.set('content-range', `bytes ${range.start}-${range.end}/${size}`);
    if (request.method === 'HEAD' || size === 0) return new Response(null, { headers });
    const stream = file.createReadStream(range ?? { start: 0, end: size - 1 });
    const body = Readable.toWeb(stream) as ReadableStream<Uint8Array>;
    const response = new Response(body, { status: range ? 206 : 200, headers });
    streaming = true;
    return response;
  } finally {
    if (!streaming) await file.close();
  }
}

export function handleMedia(folder: () => string): void {
  protocol.handle(MEDIA_SCHEME, (request) => serveMedia(folder(), request));
}
