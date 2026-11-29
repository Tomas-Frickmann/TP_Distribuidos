import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PetsModule } from '../pets/pets.module.js';
import { DevicesController } from './devices.controller.js';
import { DevicesService } from './devices.service.js';
import { PairingCodeEntity } from './entities/pairing-code.entity.js';
import { PairingCodesRepository } from './pairing-codes.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([PairingCodeEntity]), PetsModule],
  controllers: [DevicesController],
  providers: [PairingCodesRepository, DevicesService],
  exports: [DevicesService],
})
export class DevicesModule {}
