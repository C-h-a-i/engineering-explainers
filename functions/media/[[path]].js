// Byte-range support for everything under /media/.
//
// A browser playing a video asks for one piece of the file at a time ("Range: bytes=…").
// Cloudflare Pages ignores that header for static files and always sends the whole file,
// which Safari and iPhones refuse to play and which makes seeking re-download the video.
// This answers those requests with just the bytes asked for (206 Partial Content).
// Requests without a Range header are passed straight through to the static file.

export async function onRequest({ request, env }) {
  const range = request.headers.get('Range');
  if (!range || (request.method !== 'GET' && request.method !== 'HEAD')) {
    return env.ASSETS.fetch(request);
  }

  // Ask for the whole file, without the Range header.
  const headers = new Headers(request.headers);
  headers.delete('Range');
  headers.delete('If-Range');
  const whole = await env.ASSETS.fetch(new Request(request.url, { method: 'GET', headers }));
  if (whole.status !== 200 || !whole.body) return whole;

  // The static file usually states its length. When it does not, read it whole to find out.
  let size = Number(whole.headers.get('Content-Length') || NaN);
  let bytes = null;
  if (!Number.isFinite(size) || size <= 0) {
    bytes = new Uint8Array(await whole.arrayBuffer());
    size = bytes.byteLength;
    if (!size) return new Response(null, { status: 200, headers: whole.headers });
  }

  // One range only: "bytes=start-end", "bytes=start-" or "bytes=-suffix". Anything else gets the whole file.
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || (m[1] === '' && m[2] === '')) {
    return bytes ? new Response(bytes, { status: 200, headers: whole.headers }) : whole;
  }
  let start;
  let end;
  if (m[1] === '') {
    const suffix = Number(m[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) {
    if (!bytes) whole.body.cancel();
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' },
    });
  }

  const out = new Headers(whole.headers);
  out.set('Content-Range', `bytes ${start}-${end}/${size}`);
  out.set('Content-Length', String(end - start + 1));
  out.set('Accept-Ranges', 'bytes');

  out.delete('Transfer-Encoding');

  if (request.method === 'HEAD') {
    if (!bytes) whole.body.cancel();
    return new Response(null, { status: 206, headers: out });
  }

  const part = bytes ? bytes.subarray(start, end + 1) : slice(whole.body, start, end + 1);
  return new Response(part, { status: 206, headers: out });
}

// Pass through only bytes [from, to) of a stream, then stop reading it.
function slice(body, from, to) {
  const reader = body.getReader();
  let pos = 0;
  return new ReadableStream({
    async pull(controller) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) { controller.close(); return; }
        const chunkStart = pos;
        pos += value.byteLength;
        if (pos <= from) continue; // still before the range
        const a = Math.max(0, from - chunkStart);
        const b = Math.min(value.byteLength, to - chunkStart);
        if (b > a) controller.enqueue(value.subarray(a, b));
        if (pos >= to) {
          reader.cancel();
          controller.close();
        }
        return;
      }
    },
    cancel(reason) {
      reader.cancel(reason);
    },
  });
}
