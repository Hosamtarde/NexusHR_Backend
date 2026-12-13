import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
  INVALID_BODY,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import {
  SavedUserResponseDto,
  UpdatedProfileResponseDto,
  UserResponseDto,
} from './dto/user-response.dto';
import { MessageResponseDto } from '../../common/dto/api-response.dto';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { SetPasswordDto } from './dto/set-password.dto';

@ApiTags('users')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @ApiOperation({
    summary: 'Get my profile',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiSuccessResponse({ type: UserResponseDto, description: 'The profile' })
  @Get('me')
  getMe(@CurrentUser('user_id') userId: number) {
    return this.usersService.findById(userId);
  }

  @ApiOperation({
    summary: 'Update my profile',
    description: `${ACCESS.AUTHENTICATED}\n\nOnly the fields that are sent are changed. In the response, a field that was not sent can be missing or null although its stored value is unchanged: read \`GET /users/me\` for the full profile.`,
  })
  @ApiSuccessResponse({
    type: UpdatedProfileResponseDto,
    description: 'The updated profile',
  })
  @ApiErrorResponses({ 400: INVALID_BODY })
  @Put('me')
  updateMe(
    @CurrentUser('user_id') userId: number,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(userId, dto);
  }

  @ApiOperation({
    summary: 'Change my password',
    description: ACCESS.AUTHENTICATED,
  })
  @ApiSuccessResponse({
    type: MessageResponseDto,
    description: 'Password changed',
  })
  @ApiErrorResponses({
    400: INVALID_BODY,
    401: 'The current password is wrong, or the access token is not valid',
  })
  @Patch('me/password')
  changePassword(
    @CurrentUser('user_id') userId: number,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.usersService.changePassword(userId, dto);
  }

  @ApiOperation({
    summary: 'Set the password of a user',
    description: ACCESS.HR,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'User id' })
  @ApiSuccessResponse({
    type: MessageResponseDto,
    description: 'Password updated',
  })
  @ApiErrorResponses({
    400: 'The id is not a whole number, or the body is invalid',
    403: ROLE_FORBIDDEN,
    404: 'The user does not exist or is inactive',
  })
  @Patch(':id/password')
  @UseGuards(RolesGuard)
  @Roles(Role.HR_ADMIN)
  setPassword(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetPasswordDto,
    @CurrentUser('user_id') actorId: number,
  ) {
    return this.usersService.setPassword(id, dto.new_password, actorId);
  }

  @ApiOperation({
    summary: 'Change the role of a user',
    description: ACCESS.HR,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'User id' })
  @ApiSuccessResponse({
    type: SavedUserResponseDto,
    description: 'The user with the new role',
  })
  @ApiErrorResponses({
    400: 'The id or the role is invalid, or the user is yourself',
    403: ROLE_FORBIDDEN,
    404: 'The user does not exist',
  })
  @Patch(':id/role')
  @UseGuards(RolesGuard)
  @Roles(Role.HR_ADMIN)
  updateRole(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRoleDto,
    @CurrentUser('user_id') actorId: number,
  ) {
    return this.usersService.updateRole(id, dto.role, actorId);
  }
}
