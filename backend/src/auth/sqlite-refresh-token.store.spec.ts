import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SqliteRefreshTokenStore } from './sqlite-refresh-token.store.js';

describe('SqliteRefreshTokenStore', () => {
  let tokenRepo: {
    findOne: jest.Mock;
    delete: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
    find: jest.Mock;
  };
  let revokedRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    count: jest.Mock;
  };
  let storage: { registerSource: jest.Mock };
  let store: SqliteRefreshTokenStore;

  beforeEach(() => {
    tokenRepo = {
      findOne: jest.fn(),
      delete: jest.fn(),
      create: jest.fn((v) => v),
      save: jest.fn(),
      update: jest.fn(),
      find: jest.fn(),
    };
    revokedRepo = {
      findOne: jest.fn(),
      create: jest.fn((v) => v),
      save: jest.fn(),
      count: jest.fn(),
    };
    storage = { registerSource: jest.fn() };

    store = new SqliteRefreshTokenStore(
      tokenRepo as never,
      revokedRepo as never,
      storage as never,
    );
  });

  it('se registra automáticamente como refreshTokens en AuthenticationStorage', () => {
    expect(storage.registerSource).toHaveBeenCalledWith({ refreshTokens: store });
  });

  it('markRefreshTokenUsed devuelve true solo si afectó una fila sin usar', async () => {
    tokenRepo.update.mockResolvedValueOnce({ affected: 1 });
    tokenRepo.update.mockResolvedValueOnce({ affected: 0 });

    const now = new Date();
    expect(await store.markRefreshTokenUsed('tok-1', now)).toBe(true);
    expect(await store.markRefreshTokenUsed('tok-1', now)).toBe(false);
  });

  it('revokeUserRefreshTokens revoca todas las familias únicas del usuario', async () => {
    tokenRepo.find.mockResolvedValue([
      { familyId: 'fam-1' },
      { familyId: 'fam-1' },
      { familyId: 'fam-2' },
    ]);
    revokedRepo.findOne.mockResolvedValue(null);

    await store.revokeUserRefreshTokens('user-1');

    expect(revokedRepo.save).toHaveBeenCalledTimes(2);
  });
});
