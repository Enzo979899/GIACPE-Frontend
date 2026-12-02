export class HttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Error HTTP ${status}`);
    this.status = status;
  }
}
