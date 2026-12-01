import { BadRequestException } from '@nestjs/common';
import { LeaveBalancesController } from './leave-balances.controller';
import { ParseYearPipe } from '../../common/pipes/parse-year.pipe';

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
    await controller.findMine(7, 2025);
    expect(asked).toEqual([{ userId: 7, year: 2025 }]);
  });
});

describe('ParseYearPipe', () => {
  const pipe = new ParseYearPipe();

  it('leaves a missing or empty year undefined', () => {
    expect(pipe.transform(undefined)).toBeUndefined();
    expect(pipe.transform('')).toBeUndefined();
  });

  it('reads a whole year', () => {
    expect(pipe.transform('2026')).toBe(2026);
  });

  it.each(['abc', '2026.5', '1999', '2101', '20x6'])(
    'rejects %s with 400',
    (value) => {
      expect(() => pipe.transform(value)).toThrow(
        new BadRequestException(
          'year must be a whole number between 2000 and 2100',
        ),
      );
    },
  );
});
