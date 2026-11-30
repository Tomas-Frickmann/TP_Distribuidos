import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LostPetReportEntity } from '../lost-pet/entities/lost-pet-report.entity.js';
import { PetEntity } from './entities/pet.entity.js';
import { PetsController } from './pets.controller.js';
import { PetsRepository } from './pets.repository.js';
import { PetsService } from './pets.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PetEntity, LostPetReportEntity])],
  controllers: [PetsController],
  providers: [PetsRepository, PetsService],
  exports: [PetsRepository, PetsService],
})
export class PetsModule {}
