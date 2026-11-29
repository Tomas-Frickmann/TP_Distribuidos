import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { UserEntity } from '../users/entities/user.entity.js';
import { UsersRepository } from '../users/users.repository.js';
import { LoginDto, RegisterDto } from './dto/auth.dto.js';

export interface PublicUserDto {
  id: string;
  email: string;
  name: string;
  phone: string | null;
}

export interface AuthResponseDto {
  accessToken: string;
  tokenType: 'Bearer';
  refreshToken: string;
  expiresIn: number;
  user: PublicUserDto;
}

/**
 * Servicio de autenticación: registro, login, refresco con rotación y cierre de sesión.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepo: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const existing = await this.usersRepo.findByEmail(dto.email);
    if (existing) {
      throw new ConflictException({
        message: 'Ya existe un usuario registrado con ese email',
        code: 'EMAIL_ALREADY_EXISTS',
      });
    }

    const passwordHash = await this.hasher.hash(dto.password);
    const user = await this.usersRepo.createAndSave({
      email: dto.email,
      name: dto.name,
      phone: dto.phone ?? null,
      passwordHash,
    });

    const pair = await this.tokens.issue(user.id, {
      claims: { email: user.email },
    });

    return {
      accessToken: pair.accessToken,
      tokenType: 'Bearer',
      refreshToken: pair.refreshToken,
      expiresIn: pair.expiresIn,
      user: this.toPublicUser(user),
    };
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.usersRepo.findByEmail(dto.email);
    if (!user) {
      throw new UnauthorizedException({
        message: 'Credenciales inválidas',
        code: 'INVALID_CREDENTIALS',
      });
    }

    const valid = await this.hasher.verify(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException({
        message: 'Credenciales inválidas',
        code: 'INVALID_CREDENTIALS',
      });
    }

    const pair = await this.tokens.issue(user.id, {
      claims: { email: user.email },
    });

    return {
      accessToken: pair.accessToken,
      tokenType: 'Bearer',
      refreshToken: pair.refreshToken,
      expiresIn: pair.expiresIn,
      user: this.toPublicUser(user),
    };
  }

  async refresh(refreshToken: string) {
    try {
      const pair = await this.tokens.refresh(refreshToken);
      return {
        accessToken: pair.accessToken,
        refreshToken: pair.refreshToken,
        expiresIn: pair.expiresIn,
      };
    } catch {
      throw new UnauthorizedException({
        message: 'Token de refresco inválido, vencido o reutilizado',
        code: 'INVALID_REFRESH_TOKEN',
      });
    }
  }

  async logout(refreshToken: string): Promise<{ success: true }> {
    await this.tokens.revoke(refreshToken);
    return { success: true };
  }

  async logoutAll(userId: string): Promise<{ success: true }> {
    await this.tokens.revokeAll(userId);
    return { success: true };
  }

  toPublicUser(user: UserEntity): PublicUserDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone ?? null,
    };
  }
}
