import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Almacena tokens de refresco emitidos por @nestjs/authentication para persistir sesiones entre reinicios.
 */
@Entity('refresh_tokens')
export class RefreshTokenEntity {
  @PrimaryColumn()
  id!: string;

  @Index()
  @Column()
  familyId!: string;

  @Index()
  @Column()
  userId!: string;

  @Column({ type: 'datetime' })
  createdAt!: Date;

  @Column({ type: 'datetime' })
  expiresAt!: Date;

  @Index()
  @Column({ type: 'datetime' })
  familyExpiresAt!: Date;

  @Column({ type: 'datetime', nullable: true })
  usedAt!: Date | null;

  @Column({ type: 'text', nullable: true })
  claimsJson!: string | null;
}
