import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { AuthService } from './auth.service.js';
import { UsersRepository } from '../users/users.repository.js';

describe('AuthService', () => {
  let service: AuthService;
  let usersRepo: {
    findByEmail: jest.Mock;
    createAndSave: jest.Mock;
  };
  let hasher: {
    hash: jest.Mock;
    verify: jest.Mock;
  };
  let tokens: {
    issue: jest.Mock;
    refresh: jest.Mock;
    revoke: jest.Mock;
    revokeAll: jest.Mock;
  };

  beforeEach(async () => {
    usersRepo = {
      findByEmail: jest.fn(),
      createAndSave: jest.fn(),
    };
    hasher = {
      hash: jest.fn(),
      verify: jest.fn(),
    };
    tokens = {
      issue: jest.fn(),
      refresh: jest.fn(),
      revoke: jest.fn(),
      revokeAll: jest.fn(),
    };

    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersRepository, useValue: usersRepo },
        { provide: PasswordHasher, useValue: hasher },
        { provide: TokenService, useValue: tokens },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  it('registra un usuario nuevo, hashea la contraseña y emite par de tokens', async () => {
    usersRepo.findByEmail.mockResolvedValue(null);
    hasher.hash.mockResolvedValue('hashed_pw');
    usersRepo.createAndSave.mockResolvedValue({
      id: 'user-1',
      email: 'ana@ejemplo.com',
      name: 'Ana',
      phone: null,
      passwordHash: 'hashed_pw',
    });
    tokens.issue.mockResolvedValue({
      accessToken: 'acc-1',
      refreshToken: 'ref-1',
      expiresIn: 900,
    });

    const result = await service.register({
      email: 'ana@ejemplo.com',
      password: 'password123',
      name: 'Ana',
    });

    expect(hasher.hash).toHaveBeenCalledWith('password123');
    expect(tokens.issue).toHaveBeenCalledWith('user-1', {
      claims: { email: 'ana@ejemplo.com' },
    });
    expect(result.user).toEqual({
      id: 'user-1',
      email: 'ana@ejemplo.com',
      name: 'Ana',
      phone: null,
    });
    expect(result.accessToken).toBe('acc-1');
  });

  it('lanza ConflictException si el email ya existe', async () => {
    usersRepo.findByEmail.mockResolvedValue({ id: 'existing' });

    await expect(
      service.register({
        email: 'ana@ejemplo.com',
        password: 'password123',
        name: 'Ana',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rechaza login con contraseña incorrecta (401)', async () => {
    usersRepo.findByEmail.mockResolvedValue({
      id: 'user-1',
      email: 'ana@ejemplo.com',
      passwordHash: 'hashed',
    });
    hasher.verify.mockResolvedValue(false);

    await expect(
      service.login({ email: 'ana@ejemplo.com', password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza refresh token inválido o reutilizado con 401', async () => {
    tokens.refresh.mockRejectedValue(new Error('Token reused'));

    await expect(service.refresh('bad-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
