export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(
    message: string,
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    fieldErrors?: Record<string, string[]>,
    isOperational = true,
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', fieldErrors?: Record<string, string[]>) {
    super(message, 400, 'VALIDATION_ERROR', fieldErrors);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Access denied') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict', fieldErrors?: Record<string, string[]>) {
    super(message, 409, 'CONFLICT', fieldErrors);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests, please try again shortly') {
    super(message, 429, 'RATE_LIMIT_EXCEEDED');
  }
}

export class ExternalProviderError extends AppError {
  constructor(message = 'External media provider unavailable') {
    super(message, 502, 'EXTERNAL_PROVIDER_ERROR');
  }
}
