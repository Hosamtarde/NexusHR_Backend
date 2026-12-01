import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { UserEntity } from '../users/user.entity';
import { AttendanceStatus } from '../../common/enums/enums';

// report index (AddReportIndexes) and one record per user and day
// (AddDataIntegrityConstraints)
@Index('IDX_ea65ccd7b401c87400170af2d8', ['user_id', 'attendance_date'])
@Unique('uq_attendance_user_date', ['user_id', 'attendance_date'])
@Entity('attendance_records')
export class AttendanceEntity {
  @PrimaryGeneratedColumn()
  attendance_id!: number;

  @Column()
  user_id!: number;

  @ManyToOne(() => UserEntity)
  @JoinColumn({ name: 'user_id' })
  user!: UserEntity;

  @Column({ type: 'time', nullable: true })
  check_in_time!: string;

  @Column({ type: 'time', nullable: true })
  check_out_time!: string;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | null) => (value === null ? null : Number(value)),
    },
  })
  working_hours!: number;

  @Column({
    type: 'enum',
    enum: AttendanceStatus,
    default: AttendanceStatus.PRESENT,
  })
  attendance_status!: AttendanceStatus;

  @Column({ type: 'date' })
  attendance_date!: string;
}
