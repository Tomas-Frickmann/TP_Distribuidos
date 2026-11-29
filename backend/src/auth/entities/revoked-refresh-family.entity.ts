import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Registra familias de refresh tokens revocadas (por logout o detección de reutilización).
 */
@Entity('revoked_refresh_families')
export class RevokedRefreshFamilyEntity {
  @PrimaryColumn()
  familyId!: string;

  @Column({ type: 'datetime' })
  revokedAt!: Date;
}
