import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { PairingCodeEntity } from './entities/pairing-code.entity.js';

@Injectable()
export class PairingCodesRepository {
  constructor(
    @InjectRepository(PairingCodeEntity)
    private readonly repo: Repository<PairingCodeEntity>,
  ) {}

  createAndSave(data: {
    userId: string;
    code: string;
    label?: string | null;
    expiresAt: Date;
  }): Promise<PairingCodeEntity> {
    const entity = this.repo.create({
      userId: data.userId,
      code: data.code,
      label: data.label ?? null,
      expiresAt: data.expiresAt,
    });
    return this.repo.save(entity);
  }

  findActiveByUser(userId: string, now: Date): Promise<PairingCodeEntity[]> {
    return this.repo.find({
      where: {
        userId,
        expiresAt: MoreThan(now),
      },
      order: { createdAt: 'DESC' },
    });
  }
}
