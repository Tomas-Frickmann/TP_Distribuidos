import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { LostPetReportEntity } from './entities/lost-pet-report.entity.js';
import { LostPetSightingEntity } from './entities/lost-pet-sighting.entity.js';

@Injectable()
export class LostPetRepository {
  constructor(
    @InjectRepository(LostPetReportEntity)
    private readonly repo: Repository<LostPetReportEntity>,
    @InjectRepository(LostPetSightingEntity)
    private readonly sightingRepo: Repository<LostPetSightingEntity>,
  ) {}

  findActiveByPetId(petId: string): Promise<LostPetReportEntity | null> {
    return this.repo.findOne({
      where: { petId, revokedAt: IsNull() },
      order: { startedAt: 'DESC' },
    });
  }

  findActiveByToken(publicToken: string): Promise<LostPetReportEntity | null> {
    return this.repo.findOne({
      where: { publicToken, revokedAt: IsNull() },
    });
  }

  createAndSave(data: {
    petId: string;
    ownerId: string;
    publicToken: string;
    shareContactPhone?: boolean;
  }): Promise<LostPetReportEntity> {
    const entity = this.repo.create({
      petId: data.petId,
      ownerId: data.ownerId,
      publicToken: data.publicToken,
      shareContactPhone: data.shareContactPhone ?? true,
      revokedAt: null,
    });
    return this.repo.save(entity);
  }

  saveReport(report: LostPetReportEntity): Promise<LostPetReportEntity> {
    return this.repo.save(report);
  }

  async revokeAllForPet(petId: string, revokedAt: Date): Promise<void> {
    await this.repo.update({ petId, revokedAt: IsNull() }, { revokedAt });
  }

  createSighting(data: {
    reportId: string;
    petId: string;
    lat: number;
    lon: number;
    note?: string | null;
    reporterName?: string | null;
    reporterContact?: string | null;
  }): Promise<LostPetSightingEntity> {
    const entity = this.sightingRepo.create({
      reportId: data.reportId,
      petId: data.petId,
      lat: data.lat,
      lon: data.lon,
      note: data.note ?? null,
      reporterName: data.reporterName ?? null,
      reporterContact: data.reporterContact ?? null,
    });
    return this.sightingRepo.save(entity);
  }

  findSightingsByReportId(reportId: string, limit = 20): Promise<LostPetSightingEntity[]> {
    return this.sightingRepo.find({
      where: { reportId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  countSightingsByReportId(reportId: string): Promise<number> {
    return this.sightingRepo.count({ where: { reportId } });
  }
}
