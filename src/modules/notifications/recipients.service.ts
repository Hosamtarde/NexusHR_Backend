import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from '../users/user.entity';
import { EmployeeProfileEntity } from '../employees/employee-profile.entity';
import { Role } from '../../common/enums/enums';
import { canReviewRequest } from '../requests/request-rules.helper';

@Injectable()
export class RecipientsService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly usersRepository: Repository<UserEntity>,
    @InjectRepository(EmployeeProfileEntity)
    private readonly profilesRepository: Repository<EmployeeProfileEntity>,
  ) {}

  async getName(userId: number): Promise<string> {
    const user = await this.usersRepository.findOne({
      where: { user_id: userId },
      select: { first_name: true, last_name: true },
    });
    return user ? `${user.first_name} ${user.last_name}` : 'Employee';
  }

  async getContact(
    userId: number,
  ): Promise<{ name: string; email: string } | null> {
    const user = await this.usersRepository.findOne({
      where: { user_id: userId },
    });

    if (!user) {
      return null;
    }

    return {
      name: `${user.first_name} ${user.last_name}`,
      email: user.email,
    };
  }

  /**
   * Who is told about a new or withdrawn request: the direct manager in the
   * reporting line when that person may review it, otherwise every active
   * HR admin.
   */
  async getApproverIds(employeeId: number): Promise<number[]> {
    const profile = await this.profilesRepository.findOne({
      where: { user_id: employeeId },
      relations: { manager: true },
    });

    const manager = profile?.manager ?? null;

    if (
      manager?.status &&
      canReviewRequest({
        role: manager.role,
        actorId: manager.user_id,
        ownerId: employeeId,
        isInScope: true,
      })
    ) {
      return [manager.user_id];
    }

    return this.getHrAdminIds();
  }

  async getHrAdminIds(): Promise<number[]> {
    const admins = await this.usersRepository.find({
      where: { role: Role.HR_ADMIN, status: true },
      select: { user_id: true },
    });
    return admins.map((admin) => admin.user_id);
  }
}
