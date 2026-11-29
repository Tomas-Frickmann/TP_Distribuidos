import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Registra los códigos de emparejamiento generados por cada usuario
 * para filtrar los dispositivos recién apareados dentro de la ventana de 10 minutos.
 */
@Entity('pairing_codes')
export class PairingCodeEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  userId!: string;

  @Column()
  code!: string;

  @Column({ type: 'text', nullable: true })
  label!: string | null;

  @Column({ type: 'datetime' })
  expiresAt!: Date;

  @CreateDateColumn()
  createdAt!: Date;
}
