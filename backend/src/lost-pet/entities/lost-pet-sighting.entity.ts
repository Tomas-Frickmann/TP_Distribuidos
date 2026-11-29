import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Avistamiento geolocalizado reportado por un tercero en el enlace público de mascota perdida.
 */
@Entity('lost_pet_sightings')
export class LostPetSightingEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  reportId!: string;

  @Index()
  @Column()
  petId!: string;

  @Column({ type: 'real' })
  lat!: number;

  @Column({ type: 'real' })
  lon!: number;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @Column({ type: 'text', nullable: true })
  reporterName!: string | null;

  @Column({ type: 'text', nullable: true })
  reporterContact!: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}
