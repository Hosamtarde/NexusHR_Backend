import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { UserEntity } from '../users/user.entity';

@Entity('refresh_tokens')
@Unique('uq_refresh_token_hash', ['token_hash'])
@Index('idx_refresh_user', ['user_id', 'revoked_at'])
export class RefreshTokenEntity {
  @PrimaryGeneratedColumn()
  token_id!: number;

  @Column()
  user_id!: number;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_refresh_user' })
  user?: UserEntity;

  /** sha256 hex of the refresh token, never the token itself */
  @Column({ type: 'char', length: 64 })
  token_hash!: string;

  @Column({ type: 'datetime' })
  expires_at!: Date;

  @Column({ type: 'datetime', nullable: true })
  revoked_at!: Date | null;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  created_at!: Date;
}
