import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';
import { RevokedRefreshFamilyEntity } from './entities/revoked-refresh-family.entity.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { SqliteRefreshTokenStore } from './sqlite-refresh-token.store.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([RefreshTokenEntity, RevokedRefreshFamilyEntity]),
    UsersModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthProvider, SqliteRefreshTokenStore],
  exports: [AuthService],
})
export class AuthModule {}
