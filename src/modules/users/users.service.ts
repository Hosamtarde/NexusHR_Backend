import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { UserEntity } from './user.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { Role } from '../../common/enums/enums';
import { ChatCredentialsService } from '../rocketchat/chat-credentials.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AUTH_EVENTS } from '../../common/events/auth-events';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly usersRepository: Repository<UserEntity>,
    private readonly chatCredentials: ChatCredentialsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async findByEmailWithPassword(email: string): Promise<UserEntity | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect(['user.password', 'user.chat_user_id'])
      .where('user.email = :email', { email })
      .getOne();
  }

  async findById(id: number): Promise<UserEntity> {
    const user = await this.usersRepository.findOne({ where: { user_id: id } });
    if (!user) {
      throw new NotFoundException(`User #${id} not found`);
    }
    return user;
  }

  async findByIdWithChat(id: number): Promise<UserEntity> {
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.chat_user_id')
      .where('user.user_id = :id', { id })
      .getOne();
    if (!user) {
      throw new NotFoundException(`User #${id} not found`);
    }
    return user;
  }

  async updateRole(
    userId: number,
    role: Role,
    actorId: number,
  ): Promise<UserEntity> {
    if (userId === actorId) {
      throw new BadRequestException('You cannot change your own role');
    }

    const user = await this.findById(userId);

    if (user.role === role) {
      return user;
    }

    user.role = role;
    const saved = await this.usersRepository.save(user);
    this.eventEmitter.emit(AUTH_EVENTS.USER_ACCESS_CHANGED, { userId });

    this.logger.log(`User #${userId} role changed to ${role} by #${actorId}`);

    return saved;
  }

  async updateProfile(
    userId: number,
    dto: UpdateProfileDto,
  ): Promise<UserEntity> {
    const user = await this.findById(userId);

    Object.assign(user, dto);
    const saved = await this.usersRepository.save(user);

    this.logger.log(`User #${userId} updated their own profile`);

    return saved;
  }

  async setPassword(
    userId: number,
    newPassword: string,
    actorId: number,
  ): Promise<{ message: string }> {
    const user = await this.findById(userId);
    if (!user.status) {
      throw new NotFoundException(`User #${userId} not found`);
    }

    const hashed = await bcrypt.hash(newPassword, 10);
    await this.usersRepository.update(userId, { password: hashed });

    await this.chatCredentials.syncPassword(userId, newPassword);

    this.logger.log(`User #${userId} password was set by HR user #${actorId}`);

    return { message: 'Password updated successfully' };
  }

  async changePassword(
    userId: number,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.user_id = :userId', { userId })
      .getOne();

    if (!user) {
      throw new NotFoundException(`User #${userId} not found`);
    }

    const matches = await bcrypt.compare(dto.current_password, user.password);
    if (!matches) {
      this.logger.warn(
        `Password change rejected for user #${userId}: wrong current password`,
      );
      throw new UnauthorizedException('Current password is incorrect');
    }

    const hashed = await bcrypt.hash(dto.new_password, 10);
    await this.usersRepository.update(userId, { password: hashed });

    await this.chatCredentials.syncPassword(userId, dto.new_password);

    this.logger.log(`User #${userId} changed their password`);

    return { message: 'Password changed successfully' };
  }
}
