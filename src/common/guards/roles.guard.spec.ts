import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../enums/enums';
import { httpContext } from '../../../test/support/unit';

@Roles(Role.HR_ADMIN)
class HrOnlyController {
  list(this: void) {}

  @Roles(Role.EMPLOYEE, Role.MANAGER, Role.HR_ADMIN)
  openToAll(this: void) {}
}

class PublicController {
  anything(this: void) {}
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  const run = (
    user: { role: Role } | undefined,
    handler: () => void,
    controller: new () => unknown,
  ) => guard.canActivate(httpContext({ user }, {}, handler, controller));

  it('lets everyone through when no roles are required', () => {
    expect(
      run(undefined, PublicController.prototype.anything, PublicController),
    ).toBe(true);
  });

  it('applies the controller-level roles to handlers without their own', () => {
    expect(
      run(
        { role: Role.HR_ADMIN },
        HrOnlyController.prototype.list,
        HrOnlyController,
      ),
    ).toBe(true);
    expect(() =>
      run(
        { role: Role.MANAGER },
        HrOnlyController.prototype.list,
        HrOnlyController,
      ),
    ).toThrow(ForbiddenException);
  });

  it('lets a handler-level list override the controller-level one', () => {
    expect(
      run(
        { role: Role.EMPLOYEE },
        HrOnlyController.prototype.openToAll,
        HrOnlyController,
      ),
    ).toBe(true);
  });

  it('rejects a request without an authenticated user', () => {
    expect(() =>
      run(undefined, HrOnlyController.prototype.list, HrOnlyController),
    ).toThrow('User not authenticated');
  });

  it('rejects the applicant role on employee routes', () => {
    expect(() =>
      run(
        { role: Role.APPLICANT },
        HrOnlyController.prototype.openToAll,
        HrOnlyController,
      ),
    ).toThrow('You do not have permission to access this resource');
  });
});
