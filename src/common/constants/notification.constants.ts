import { RequestType } from '../enums/enums';

export const LOW_LEAVE_BALANCE_THRESHOLD = 3;

export const COMPANY_NAME = 'HRMS';

export const REQUEST_LABELS: Record<RequestType, string> = {
  [RequestType.LEAVE]: 'leave',
  [RequestType.LOAN]: 'loan',
  [RequestType.PERMISSION]: 'permission',
  [RequestType.CUSTOM]: 'custom',
};
