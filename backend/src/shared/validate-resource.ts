import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { badRequest } from '@/shared/errors.js';

type ParsedResource = {
  body: unknown;
  query: unknown;
  params: unknown;
  headers: unknown;
};

function isParsedResource(value: unknown): value is ParsedResource {
  return value !== null && typeof value === 'object'
    && 'body' in value && 'query' in value && 'params' in value && 'headers' in value;
}

function replaceObject(target: Record<string, unknown>, value: unknown): void {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  for (const key of Object.keys(target)) delete target[key];
  Object.assign(target, source);
}

export function validateResource(schema: ZodTypeAny): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse({
      body: req.body ?? {},
      query: req.query,
      params: req.params,
      headers: req.headers,
    });

    if (!result.success) {
      if (!(result.error instanceof ZodError)) {
        next(result.error);
        return;
      }

      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      const isDevelopment = process.env.NODE_ENV === 'development';
      const message = isDevelopment
        ? details[0]?.message ?? 'Request validation failed.'
        : 'Payload is incorrect or missing fields.';

      next(badRequest('VALIDATION_ERROR', message, details));
      return;
    }

    if (!isParsedResource(result.data)) {
      next(new Error('Validation schema must return a request resource.'));
      return;
    }

    const parsed = result.data;
    req.body = parsed.body;
    replaceObject(req.query as Record<string, unknown>, parsed.query);
    replaceObject(req.params as Record<string, unknown>, parsed.params);
    replaceObject(req.headers as Record<string, unknown>, parsed.headers);
    next();
  };
}
