import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from './entities/user.entity.js';

export interface CreateUserData {
  email: string;
  name: string;
  phone?: string | null;
  passwordHash: string;
}

/**
 * Repositorio de usuarios que encapsula el acceso a TypeORM.
 */
@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repo: Repository<UserEntity>,
  ) {}

  findById(id: string): Promise<UserEntity | null> {
    return this.repo.findOne({ where: { id } });
  }

  findByEmail(email: string): Promise<UserEntity | null> {
    return this.repo.findOne({ where: { email: email.toLowerCase().trim() } });
  }

  createAndSave(data: CreateUserData): Promise<UserEntity> {
    const user = this.repo.create({
      email: data.email.toLowerCase().trim(),
      name: data.name.trim(),
      phone: data.phone ?? null,
      passwordHash: data.passwordHash,
    });
    return this.repo.save(user);
  }
}
