import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { UserEntity } from '../users/user.entity';
import { EmployeeProfileEntity } from '../employees/employee-profile.entity';
import { DepartmentEntity } from './department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { PaginatedResult } from '../../common/interfaces/paginated-result.interface';
import { buildPaginatedResult } from '../../common/helpers/pagination.helper';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Injectable()
export class DepartmentsService {
  constructor(
    @InjectRepository(DepartmentEntity)
    private readonly departmentsRepository: Repository<DepartmentEntity>,
  ) {}

  async findAll(
    paginationDto: PaginationDto,
  ): Promise<PaginatedResult<DepartmentEntity>> {
    const { page, limit } = paginationDto;

    const [data, total] = await this.departmentsRepository.findAndCount({
      relations: { manager: true },
      order: { department_id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return buildPaginatedResult(data, total, page, limit);
  }

  async findOne(id: number): Promise<DepartmentEntity> {
    const department = await this.departmentsRepository.findOne({
      where: { department_id: id },
      relations: { manager: true },
    });
    if (!department) {
      throw new NotFoundException(`Department #${id} not found`);
    }
    return department;
  }

  async create(dto: CreateDepartmentDto): Promise<DepartmentEntity> {
    await this.assertManagerExists(dto.manager_id);
    const department = this.departmentsRepository.create(dto);
    return this.departmentsRepository.save(department);
  }

  async update(
    id: number,
    dto: UpdateDepartmentDto,
  ): Promise<DepartmentEntity> {
    const department = await this.departmentsRepository.findOne({
      where: { department_id: id },
    });

    if (!department) {
      throw new NotFoundException(`Department #${id} not found`);
    }
    await this.assertManagerExists(dto.manager_id);

    Object.assign(department, dto);
    await this.departmentsRepository.save(department);

    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    const department = await this.findOne(id);

    const employees = await this.departmentsRepository.manager.count(
      EmployeeProfileEntity,
      { where: { department_id: id } },
    );
    if (employees > 0) {
      throw new ConflictException(
        `Department #${id} still has ${employees} employee(s). Move them to another department first.`,
      );
    }

    try {
      await this.departmentsRepository.remove(department);
    } catch (error) {
      // still referenced elsewhere (for example by an evaluation plan)
      if (
        error instanceof QueryFailedError &&
        /ER_ROW_IS_REFERENCED/.test(
          String((error.driverError as { code?: string }).code),
        )
      ) {
        throw new ConflictException(
          `Department #${id} is still in use and cannot be deleted`,
        );
      }
      throw error;
    }
  }

  private async assertManagerExists(managerId?: number): Promise<void> {
    if (managerId === undefined || managerId === null) {
      return;
    }
    const found = await this.departmentsRepository.manager.count(UserEntity, {
      where: { user_id: managerId },
    });
    if (!found) {
      throw new BadRequestException(`User #${managerId} does not exist`);
    }
  }
}
