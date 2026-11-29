import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Entidad de mascota.
 * Campos opcionales (breed, birthDate, photoUrl) para compatibilidad entre frontends.
 */
@Entity('pets')
export class PetEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  ownerId!: string;

  @Column()
  name!: string;

  @Column()
  species!: string;

  @Column({ type: 'text', nullable: true })
  breed!: string | null;

  @Column({ type: 'text', nullable: true })
  birthDate!: string | null;

  @Column({ type: 'text', nullable: true })
  photoUrl!: string | null;

  @Index()
  @Column({ type: 'text', nullable: true })
  deviceId!: string | null;

  @Column({ default: false })
  isLost!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
