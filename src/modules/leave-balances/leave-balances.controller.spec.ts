import { BadRequestException } from '@nestjs/common';
import { LeaveBalancesController } from './leave-balances.controller';

describe('LeaveBalancesController year handling', () => {
  let asked: { userId?: number; year: number }[];
  let controller: LeaveBalancesController;

  beforeEach(() => {
    asked = [];
    controller = new LeaveBalancesController({
      findByUser: (userId: number, year: number) => {
        asked.push({ userId, year });
        return Promise.resolve([]);
      },
      calculateForYear: (year: number) => {
        asked.push({ year });
        return Promise.resolve({ year });
      },
    } as never);
  });

  it('shows the current year when none is given', async () => {
    await controller.findMine(7);
    await controller.calculate();
    const year = new Date().getFullYear();
    expect(asked).toEqual([{ userId: 7, year }, { year }]);
  });

  it('uses the requested year for the signed-in user', async () => {
    await controller.findMine(7, '2025');
    expect(asked).toEqual([{ userId: 7, year: 2025 }]);
  });

  // TODO: known bug. "year" is read with Number() and no validation, so
  // ?year=abc reaches the database as NaN (the e2e test shows a 500).
  it.failing('rejects a non-numeric year', async () => {
    await expect(controller.findMine(7, 'abc')).rejects.toThrow(
      BadRequestException,
    );
  });

  it.failing('rejects a non-numeric year when calculating', async () => {
    await expect(controller.calculate('abc')).rejects.toThrow(
      BadRequestException,
    );
  });
});
