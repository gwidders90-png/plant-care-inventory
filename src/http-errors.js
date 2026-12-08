export function httpError(status, message) {
  return Object.assign(new Error(message), { status, expose: true });
}

export const notFound = (what = 'Not found') => httpError(404, what);
export const badRequest = (msg) => httpError(400, msg);
