import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { type ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitGuard, type RateLimitOptions } from './rate-limit.guard.js';

describe('RateLimitGuard', () => {
  let reflector: { getAllAndOverride: jest.Mock };
  let guard: RateLimitGuard;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    reflector = { getAllAndOverride: jest.fn() };
    guard = new RateLimitGuard(reflector as unknown as Reflector);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function createContext(opts: {
    ip?: string;
    forwardedFor?: string;
    method?: string;
    path?: string;
  }) {
    const setHeader = jest.fn();
    const request = {
      ip: opts.ip ?? '127.0.0.1',
      method: opts.method ?? 'POST',
      path: opts.path ?? '/api/v1/public/lost-pet/tok/sightings',
      headers: opts.forwardedFor ? { 'x-forwarded-for': opts.forwardedFor } : {},
      socket: { remoteAddress: opts.ip ?? '127.0.0.1' },
    };
    const response = { setHeader };

    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as unknown as ExecutionContext;

    return { context, setHeader };
  }

  it('permite solicitudes cuando no hay metadata de rate limit', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const { context } = createContext({});

    expect(guard.canActivate(context)).toBe(true);
  });

  it('permite solicitudes dentro del límite y bloquea con 429 + Retry-After al excederlo', () => {
    const options: RateLimitOptions = {
      limit: 3,
      windowMs: 60_000,
      keyPrefix: 'test-sightings',
    };
    reflector.getAllAndOverride.mockReturnValue(options);

    const { context, setHeader } = createContext({ ip: '10.0.0.1' });

    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);

    let thrown: unknown;
    try {
      guard.canActivate(context);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    const httpErr = thrown as HttpException;
    expect(httpErr.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(httpErr.getResponse()).toMatchObject({ code: 'RATE_LIMIT_EXCEEDED' });
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '60');
  });

  it('aísla contadores por IP incluyendo el primer salto de X-Forwarded-For', () => {
    const options: RateLimitOptions = {
      limit: 1,
      windowMs: 60_000,
      keyPrefix: 'test-xff',
    };
    reflector.getAllAndOverride.mockReturnValue(options);

    const clientA = createContext({ ip: '10.0.0.1', forwardedFor: '203.0.113.10, 10.0.0.1' });
    const clientB = createContext({ ip: '10.0.0.1', forwardedFor: '203.0.113.11, 10.0.0.1' });

    expect(guard.canActivate(clientA.context)).toBe(true);
    expect(() => guard.canActivate(clientA.context)).toThrow(HttpException);
    expect(guard.canActivate(clientB.context)).toBe(true);
  });

  it('restaura el acceso cuando expira la ventana deslizante', () => {
    const options: RateLimitOptions = {
      limit: 2,
      windowMs: 10_000,
      keyPrefix: 'test-window',
    };
    reflector.getAllAndOverride.mockReturnValue(options);

    const { context } = createContext({ ip: '10.0.0.5' });

    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrow(HttpException);

    jest.advanceTimersByTime(10_001);

    expect(guard.canActivate(context)).toBe(true);
  });
});
