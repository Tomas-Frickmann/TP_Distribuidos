import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { IsNull, LessThan, Repository } from 'typeorm';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';
import { RevokedRefreshFamilyEntity } from './entities/revoked-refresh-family.entity.js';

/**
 * Implementación persistente en SQLite (TypeORM) de RefreshTokenStore
 * para @nestjs/authentication.
 */
@Injectable()
export class SqliteRefreshTokenStore implements RefreshTokenStore {
  constructor(
    @InjectRepository(RefreshTokenEntity)
    private readonly tokenRepo: Repository<RefreshTokenEntity>,
    @InjectRepository(RevokedRefreshFamilyEntity)
    private readonly revokedRepo: Repository<RevokedRefreshFamilyEntity>,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.tokenRepo.findOne({ where: { id } });
    if (!row) {
      return undefined;
    }

    return {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: new Date(row.createdAt),
      expiresAt: new Date(row.expiresAt),
      familyExpiresAt: new Date(row.familyExpiresAt),
      ...(row.usedAt ? { usedAt: new Date(row.usedAt) } : {}),
      ...(row.claimsJson
        ? { claims: JSON.parse(row.claimsJson) as Record<string, unknown> }
        : {}),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.tokenRepo.delete({ familyExpiresAt: LessThan(record.createdAt) });

    const entity = this.tokenRepo.create({
      id: record.id,
      familyId: record.familyId,
      userId: record.userId,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      familyExpiresAt: record.familyExpiresAt,
      usedAt: record.usedAt ?? null,
      claimsJson: record.claims ? JSON.stringify(record.claims) : null,
    });
    await this.tokenRepo.save(entity);
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const result = await this.tokenRepo.update(
      { id, usedAt: IsNull() },
      { usedAt: at },
    );
    return (result.affected ?? 0) > 0;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const existing = await this.revokedRepo.findOne({ where: { familyId } });
    if (existing) {
      return;
    }
    await this.revokedRepo.save(
      this.revokedRepo.create({
        familyId,
        revokedAt: new Date(),
      }),
    );
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const count = await this.revokedRepo.count({ where: { familyId } });
    return count > 0;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    const rows = await this.tokenRepo.find({
      where: { userId },
      select: ['familyId'],
    });
    const uniqueFamilies = new Set(rows.map((r) => r.familyId));
    for (const familyId of uniqueFamilies) {
      await this.revokeRefreshTokenFamily(familyId);
    }
  }
}
