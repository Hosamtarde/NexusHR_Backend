import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { OrgListQueryDto } from '../../src/modules/org-chart/dto/org-list-query.dto';

/** The query string of GET /org-chart/list arrives as strings. */
async function parse(query: Record<string, string>) {
  const dto = plainToInstance(OrgListQueryDto, query);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, failed: errors.map((e) => e.property) };
}

describe('OrgListQueryDto', () => {
  it('turns the numeric filters and the paging into numbers', async () => {
    const { dto, failed } = await parse({
      departmentId: '2',
      managerId: '5',
      page: '3',
      limit: '25',
      q: 'Ahmad',
    });
    expect(failed).toEqual([]);
    expect(dto).toMatchObject({
      departmentId: 2,
      managerId: 5,
      page: 3,
      limit: 25,
      q: 'Ahmad',
    });
    expect(typeof dto.managerId).toBe('number');
    expect(typeof dto.page).toBe('number');
  });

  it('accepts an empty query', async () => {
    expect((await parse({})).failed).toEqual([]);
  });

  it.each([
    ['managerId', 'abc'],
    ['managerId', '0'],
    ['managerId', '-3'],
    ['managerId', '1.5'],
    ['page', 'first'],
    ['page', '0'],
    ['limit', '101'],
    ['limit', '0'],
    ['departmentId', '1 OR 1=1'],
  ])('rejects %s=%s', async (field, value) => {
    expect((await parse({ [field]: value })).failed).toContain(field);
  });

  it('rejects a search longer than 100 characters', async () => {
    expect((await parse({ q: 'x'.repeat(101) })).failed).toContain('q');
  });

  it('rejects an unknown parameter', async () => {
    expect((await parse({ role: 'hr_admin' })).failed).toContain('role');
  });
});
