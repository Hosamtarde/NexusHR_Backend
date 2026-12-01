import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

export const MIN_YEAR = 2000;
export const MAX_YEAR = 2100;

/**
 * Optional "year" query parameter: missing stays undefined, anything that is
 * not a whole number between 2000 and 2100 is a 400.
 */
@Injectable()
export class ParseYearPipe implements PipeTransform<
  string | undefined,
  number | undefined
> {
  transform(value: string | undefined): number | undefined {
    if (value === undefined || value === '') {
      return undefined;
    }
    const year = Number(value);
    if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
      throw new BadRequestException(
        `year must be a whole number between ${MIN_YEAR} and ${MAX_YEAR}`,
      );
    }
    return year;
  }
}
