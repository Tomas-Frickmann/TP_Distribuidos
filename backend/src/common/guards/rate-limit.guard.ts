import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  keyPrefix?: string;
}

export const RATE_LIMIT_METADATA_KEY = 'rate_limit_options';

export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_METADATA_KEY, options);

const PRUNE_THRESHOLD = 1_000;
const MAX_TRACKED_KEYS = 5_000;

/**
 * Guard de rate limiting en memoria por IP usando ventana deslizante.
 * Acota el tamaño del mapa interno para evitar crecimiento ilimitado de memoria.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(
      RATE_LIMIT_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!options) {
      return true;
    }

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const now = Date.now();
    const windowStart = now - options.windowMs;
    const clientIp = this.extractClientIp(request);
    const routeSegment =
      options.keyPrefix ??
      `${request.method}:${(request.route as { path?: string } | undefined)?.path ?? request.path}`;
    const key = `${routeSegment}:${clientIp}`;

    const existing = this.hits.get(key) ?? [];
    const recent = existing.filter((ts) => ts > windowStart);

    if (recent.length >= options.limit) {
      this.hits.set(key, recent);
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((recent[0] + options.windowMs - now) / 1000),
      );
      response.setHeader('Retry-After', String(retryAfterSeconds));
      throw new HttpException(
        {
          message: `Demasiadas solicitudes. Reintentá en ${retryAfterSeconds} segundos.`,
          code: 'RATE_LIMIT_EXCEEDED',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.hits.set(key, recent);

    if (this.hits.size > PRUNE_THRESHOLD) {
      this.pruneExpired(windowStart);
    }
    if (this.hits.size >= MAX_TRACKED_KEYS) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey !== undefined) {
        this.hits.delete(oldestKey);
      }
    }

    return true;
  }

  reset(): void {
    this.hits.clear();
  }

  private extractClientIp(request: Request): string {
    const forwardedFor = request.headers['x-forwarded-for'];
    const rawHeader = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
    if (typeof rawHeader === 'string' && rawHeader.trim().length > 0) {
      const firstHop = rawHeader.split(',')[0]?.trim();
      if (firstHop) {
        return firstHop;
      }
    }
    return request.ip || request.socket?.remoteAddress || 'unknown';
  }

  private pruneExpired(windowStart: number): void {
    for (const [key, timestamps] of this.hits.entries()) {
      const active = timestamps.filter((ts) => ts > windowStart);
      if (active.length === 0) {
        this.hits.delete(key);
      } else if (active.length !== timestamps.length) {
        this.hits.set(key, active);
      }
    }
  }
}
