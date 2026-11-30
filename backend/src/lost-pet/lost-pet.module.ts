import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RateLimitGuard } from '../common/guards/rate-limit.guard.js';
import { PetsModule } from '../pets/pets.module.js';
import { UsersModule } from '../users/users.module.js';
import { LostPetReportEntity } from './entities/lost-pet-report.entity.js';
import { LostPetSightingEntity } from './entities/lost-pet-sighting.entity.js';
import { LostPetController } from './lost-pet.controller.js';
import { LostPetReconnectListener } from './lost-pet-reconnect.listener.js';
import { LostPetRepository } from './lost-pet.repository.js';
import { LostPetService } from './lost-pet.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([LostPetReportEntity, LostPetSightingEntity]),
    PetsModule,
    UsersModule,
  ],
  controllers: [LostPetController],
  providers: [LostPetRepository, LostPetService, LostPetReconnectListener, RateLimitGuard],
  exports: [LostPetService],
})
export class LostPetModule {}
