// Stand-in for "next/server" inside the DB Worker: the public API routes of apps/web only
// use NextResponse.json(), which is a plain Response with a JSON body.
export class NextResponse extends Response {
  static json(data, init = {}) {
    const headers = new Headers(init.headers);
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    return new NextResponse(JSON.stringify(data), { ...init, headers });
  }
}
