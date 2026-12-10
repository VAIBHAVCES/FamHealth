export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, details?: unknown) => new HttpError(400, msg, details);
export const unauthorized = () => new HttpError(401, "Sign in required");
export const forbidden = (msg = "You do not have access to this") => new HttpError(403, msg);
export const notFound = (what = "Not found") => new HttpError(404, what);
