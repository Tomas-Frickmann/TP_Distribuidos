import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Reporte de mascota perdida con token público temporal revocable al encontrarla.
 */
@Entity('lost_pet_reports')
export class LostPetReportEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  petId!: string;

  @Index()
  @Column()
  ownerId!: string;

  @Index({ unique: true })
  @Column()
  publicToken!: string;

  @CreateDateColumn()
  startedAt!: Date;

  @Column({ default: true })
  shareContactPhone!: boolean;

  @Column({ type: 'datetime', nullable: true })
  revokedAt!: Date | null;
}
