// Stand-in for "next/headers" inside the DB Worker. The public routes never use the
// dashboard session; lib/auth.js only imports these, so they answer "no session".
const empty = { get: () => undefined, getAll: () => [], has: () => false, set() {}, delete() {} };
export async function cookies() { return empty; }
export async function headers() { return new Headers(); }
