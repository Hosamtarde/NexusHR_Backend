import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { buildPaginatedResult } from './pagination.helper';
import { PaginationDto } from '../dto/pagination.dto';

describe('buildPaginatedResult', () => {
  it('rounds the page count up', () => {
    expect(buildPaginatedResult([1, 2], 21, 3, 10)).toEqual({
      data: [1, 2],
      total: 21,
      page: 3,
      limit: 10,
      totalPages: 3,
    });
  });

  it('gives an exact page count when the total divides evenly', () => {
    expect(buildPaginatedResult([], 20, 1, 10).totalPages).toBe(2);
  });

  it('reports zero pages for an empty result', () => {
    expect(buildPaginatedResult([], 0, 1, 10).totalPages).toBe(0);
  });

  it('keeps a page past the end with an empty list', () => {
    const result = buildPaginatedResult([], 3, 5, 10);
    expect(result).toMatchObject({
      data: [],
      total: 3,
      page: 5,
      totalPages: 1,
    });
  });
});

describe('PaginationDto', () => {
  const check = async (query: Record<string, unknown>) => {
    const dto = plainToInstance(PaginationDto, query);
    const errors = await validate(dto);
    return { dto, fields: errors.map((error) => error.property) };
  };

  it('defaults to page 1 and 10 items', async () => {
    const { dto, fields } = await check({});
    expect(fields).toEqual([]);
    expect(dto).toMatchObject({ page: 1, limit: 10 });
  });

  it('converts query strings to numbers', async () => {
    const { dto, fields } = await check({ page: '2', limit: '25' });
    expect(fields).toEqual([]);
    expect(dto).toMatchObject({ page: 2, limit: 25 });
  });

  it('accepts the maximum limit of 100', async () => {
    expect((await check({ limit: '100' })).fields).toEqual([]);
  });

  it.each([
    [{ limit: '101' }, 'limit'],
    [{ limit: '0' }, 'limit'],
    [{ page: '0' }, 'page'],
    [{ page: 'abc' }, 'page'],
    [{ limit: '2.5' }, 'limit'],
  ])('rejects %j', async (query, field) => {
    expect((await check(query)).fields).toEqual([field]);
  });
});
