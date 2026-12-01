import {
  ConflictException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, QueryFailedError, Repository } from 'typeorm';
import { PayrollEntity } from './payroll.entity';
import { EmployeeProfileEntity } from '../employees/employee-profile.entity';
import { RequestEntity } from '../requests/request.entity';
import { GeneratePayrollDto } from './dto/generate-payroll.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { PaginatedResult } from '../../common/interfaces/paginated-result.interface';
import { buildPaginatedResult } from '../../common/helpers/pagination.helper';
import { UpdatePayrollDto } from './dto/update-payroll.dto';
import { DataSource } from 'typeorm';
import { LoanRepaymentsService } from '../loan-repayments/loan-repayments.service';
import { LoanRepaymentEntity } from '../loan-repayments/loan-repayment.entity';
import { AttendanceService } from '../attendance/attendance.service';
import { RequestsService } from '../requests/requests.service';
import {
  absenceDaysIn,
  dailyRateOf,
  firstDayOfMonth,
  lastDayOfMonth,
  netSalaryOf,
  payableWindow,
  totalDeductions,
} from './payroll.helper';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { NOTIFICATION_EVENTS } from '../../common/events/notification-events';

@Injectable()
export class PayrollService {
  private readonly logger = new Logger(PayrollService.name);

  constructor(
    @InjectRepository(PayrollEntity)
    private readonly payrollRepository: Repository<PayrollEntity>,
    @InjectRepository(EmployeeProfileEntity)
    private readonly employeeProfilesRepository: Repository<EmployeeProfileEntity>,
    @InjectRepository(RequestEntity)
    private readonly requestsRepository: Repository<RequestEntity>,
    private readonly dataSource: DataSource,
    private readonly loanRepaymentsService: LoanRepaymentsService,
    private readonly requestsService: RequestsService,
    private readonly attendanceService: AttendanceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private async countAbsenceDays(
    userId: number,
    salaryMonth: string,
    hireDate: string | Date,
  ): Promise<number> {
    const now = new Date();
    const today = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );

    if (!payableWindow(salaryMonth, hireDate, today)) {
      return 0;
    }

    const [attended, onLeave] = await Promise.all([
      this.attendanceService.getAttendedDates(userId, salaryMonth),
      this.requestsService.getApprovedLeaveDates(userId, salaryMonth),
    ]);

    return absenceDaysIn({ salaryMonth, hireDate, today, attended, onLeave });
  }

  async generateForEmployee(
    userId: number,
    requestedMonth: string,
    bonuses = 0,
  ): Promise<PayrollEntity> {
    // One payslip per calendar month: 2026-02-15 means February 2026.
    const salaryMonth = firstDayOfMonth(requestedMonth);
    const duplicate = () =>
      new ConflictException(
        `Payroll for this employee already generated for ${salaryMonth}`,
      );

    const result = await this.dataSource
      .transaction(async (manager) => {
        const profilesRepo = manager.getRepository(EmployeeProfileEntity);
        const payrollRepo = manager.getRepository(PayrollEntity);

        const profile = await profilesRepo.findOne({
          where: { user_id: userId },
        });

        if (!profile) {
          throw new NotFoundException(`Employee profile #${userId} not found`);
        }

        const existing = await payrollRepo.findOne({
          where: {
            user_id: userId,
            salary_month: Between(salaryMonth, lastDayOfMonth(salaryMonth)),
          },
        });

        if (existing) {
          throw duplicate();
        }

        const basicSalary = Number(profile.basic_salary);
        const dailyRate = dailyRateOf(basicSalary);

        const loanInstallment =
          await this.loanRepaymentsService.consumeNextInstallment(
            manager,
            userId,
            null,
          );

        const { unpaidDays, halfPaidDays } =
          await this.requestsService.getLeaveDaysInMonth(userId, salaryMonth);

        const absenceDays = await this.countAbsenceDays(
          userId,
          salaryMonth,
          profile.hire_date,
        );

        const deductions = totalDeductions({
          loanInstallment,
          unpaidDays,
          halfPaidDays,
          absenceDays,
          dailyRate,
        });

        const netSalary = netSalaryOf(basicSalary, bonuses, deductions);

        const payroll = await payrollRepo.save(
          payrollRepo.create({
            user_id: userId,
            basic_salary: basicSalary,
            bonuses,
            deductions,
            net_salary: netSalary,
            salary_month: salaryMonth,
          }),
        );

        if (loanInstallment > 0) {
          await this.loanRepaymentsService.attachPayroll(
            manager,
            userId,
            payroll.payroll_id,
          );
        }

        this.logger.log(
          `Payroll #${payroll.payroll_id} for user #${userId} (${salaryMonth}) - ` +
            `basic ${basicSalary}, bonuses ${bonuses}, loan ${loanInstallment}, ` +
            `unpaid ${unpaidDays}d, half-paid ${halfPaidDays}d, ` +
            `absent ${absenceDays}d, net ${netSalary}`,
        );

        return { payroll, loanInstallment };
      })
      .catch((error: unknown) => {
        // Two requests at the same time: the unique key stops the second one
        // and its transaction (instalment included) is rolled back.
        if (
          error instanceof QueryFailedError &&
          (error.driverError as { code?: string }).code === 'ER_DUP_ENTRY'
        ) {
          throw duplicate();
        }
        throw error;
      });

    this.eventEmitter.emit(NOTIFICATION_EVENTS.PAYSLIP_GENERATED, {
      payrollId: result.payroll.payroll_id,
      userId,
      salaryMonth,
      netSalary: Number(result.payroll.net_salary),
    });

    if (result.loanInstallment > 0) {
      this.eventEmitter.emit(NOTIFICATION_EVENTS.LOAN_INSTALMENT_PAID, {
        userId,
        salaryMonth,
        amount: result.loanInstallment,
      });
    }

    return result.payroll;
  }

  async generate(
    dto: GeneratePayrollDto,
  ): Promise<PayrollEntity[] | PayrollEntity> {
    if (dto.user_id) {
      const payroll = await this.generateForEmployee(
        dto.user_id,
        dto.salary_month,
        dto.bonuses ?? 0,
      );
      this.logger.log(
        `Payroll generated for user #${dto.user_id} - month ${dto.salary_month}, net ${payroll.net_salary}`,
      );
      return payroll;
    }

    const allProfiles = await this.employeeProfilesRepository.find({
      relations: { user: true },
    });

    const activeProfiles = allProfiles.filter((p) => p.user.status === true);

    this.logger.log(
      `Starting bulk payroll for ${activeProfiles.length} active employees - month ${dto.salary_month}`,
    );

    const results: PayrollEntity[] = [];
    let skipped = 0;

    for (const profile of activeProfiles) {
      try {
        const payroll = await this.generateForEmployee(
          profile.user_id,
          dto.salary_month,
          dto.bonuses ?? 0,
        );
        results.push(payroll);
      } catch (error) {
        skipped++;
        this.logger.warn(
          `Skipped payroll for user #${profile.user_id}: ${(error as Error).message}`,
        );
        continue;
      }
    }

    this.logger.log(
      `Bulk payroll finished - generated ${results.length}, skipped ${skipped}`,
    );

    return results;
  }

  async findAll(
    paginationDto: PaginationDto,
  ): Promise<PaginatedResult<PayrollEntity>> {
    const { page, limit } = paginationDto;

    const [data, total] = await this.payrollRepository.findAndCount({
      relations: { user: true },
      order: { payroll_id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return buildPaginatedResult(data, total, page, limit);
  }

  async findByEmployee(
    userId: number,
    paginationDto: PaginationDto,
  ): Promise<PaginatedResult<PayrollEntity>> {
    const { page, limit } = paginationDto;

    const [data, total] = await this.payrollRepository.findAndCount({
      where: { user_id: userId },
      order: { salary_month: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    if (total === 0) {
      throw new NotFoundException(
        `No payroll records found for user #${userId}`,
      );
    }

    return buildPaginatedResult(data, total, page, limit);
  }

  async findOne(id: number): Promise<PayrollEntity> {
    const payroll = await this.payrollRepository.findOne({
      where: { payroll_id: id },
      relations: { user: true },
    });

    if (!payroll) {
      throw new NotFoundException(`Payroll record #${id} not found`);
    }

    return payroll;
  }

  async update(id: number, dto: UpdatePayrollDto): Promise<PayrollEntity> {
    const payroll = await this.findOne(id);

    if (dto.bonuses !== undefined) {
      payroll.bonuses = dto.bonuses;
    }
    if (dto.deductions !== undefined) {
      payroll.deductions = dto.deductions;
    }

    payroll.net_salary = netSalaryOf(
      payroll.basic_salary,
      payroll.bonuses,
      payroll.deductions,
    );

    const saved = await this.payrollRepository.save(payroll);

    this.logger.log(
      `Payroll #${id} updated - bonuses ${saved.bonuses}, deductions ${saved.deductions}, net ${saved.net_salary}`,
    );

    return saved;
  }

  async remove(id: number): Promise<{ message: string }> {
    const payroll = await this.findOne(id);

    const linkedInstalments = await this.payrollRepository.manager.count(
      LoanRepaymentEntity,
      { where: { payroll_id: id } },
    );
    if (linkedInstalments > 0) {
      throw new ConflictException(
        `Payroll record #${id} paid a loan instalment and cannot be deleted`,
      );
    }

    await this.payrollRepository.remove(payroll);

    this.logger.warn(
      `Payroll #${id} deleted - user #${payroll.user_id}, month ${payroll.salary_month}`,
    );

    return { message: `Payroll record #${id} deleted successfully` };
  }
}
