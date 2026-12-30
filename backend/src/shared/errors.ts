export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function badRequest(code: string, message: string, details?: unknown): AppError {
  return new AppError(400, code, message, details);
}

export function conflict(code: string, message: string, details?: unknown): AppError {
  return new AppError(409, code, message, details);
}

export function notFound(code: string, message: string): AppError {
  return new AppError(404, code, message);
}

export function paymentRequired(code: string, message: string, details?: unknown): AppError {
  return new AppError(402, code, message, details);
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
