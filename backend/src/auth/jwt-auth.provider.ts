import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { UserEntity } from '../users/entities/user.entity.js';
import { UsersRepository } from '../users/users.repository.js';

/**
 * Proveedor de autenticación JWT para @nestjs/authentication.
 * Valida la firma del token y resuelve el usuario desde el repositorio.
 */
@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<UserEntity> {
  constructor(
    private readonly usersRepo: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  validate({ sub }: JwtClaims): Promise<UserEntity | null> {
    if (!sub) {
      return Promise.resolve(null);
    }
    return this.usersRepo.findById(sub);
  }
}
