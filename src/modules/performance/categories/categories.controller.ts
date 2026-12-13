import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
  INVALID_BODY,
  INVALID_ID,
  INVALID_PAGINATION,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../../common/decorators/api-docs.decorator';
import { CategoryResponseDto } from './dto/category-response.dto';
import { MessageResponseDto } from '../../../common/dto/api-response.dto';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { Role } from '../../../common/enums/enums';
import { PaginationDto } from '../../../common/dto/pagination.dto';

@ApiTags('performance-categories')
@ApiBearerAuth()
@ApiErrorResponses({ 401: UNAUTHORIZED, 429: RATE_LIMITED })
@Controller('performance/categories')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @ApiOperation({
    summary: 'List criteria categories',
    description: `${ACCESS.AUTHENTICATED}\n\nReturns the active categories, ordered by name.`,
  })
  @ApiQuery({
    name: 'includeInactive',
    required: false,
    type: String,
    description:
      'Meant to include inactive categories with `true`. **Not usable at the moment:** the query validation rejects it with `400`.',
  })
  @ApiSuccessResponse({
    type: CategoryResponseDto,
    as: 'page',
    description: 'A page of categories',
  })
  @ApiErrorResponses({ 400: INVALID_PAGINATION })
  @Get()
  findAll(
    @Query() pagination: PaginationDto,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.categoriesService.findAll(
      pagination,
      includeInactive === 'true',
    );
  }

  @ApiOperation({ summary: 'Get a criteria category', description: ACCESS.HR })
  @ApiParam({ name: 'id', type: 'integer', description: 'Category id' })
  @ApiSuccessResponse({
    type: CategoryResponseDto,
    description: 'The category',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: ROLE_FORBIDDEN,
    404: 'The category does not exist',
  })
  @Get(':id')
  @Roles(Role.HR_ADMIN)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.categoriesService.findOne(id);
  }

  @ApiOperation({
    summary: 'Create a criteria category',
    description: ACCESS.HR,
  })
  @ApiSuccessResponse({
    status: 201,
    type: CategoryResponseDto,
    description: 'The new category',
  })
  @ApiErrorResponses({
    400: INVALID_BODY,
    403: ROLE_FORBIDDEN,
    409: 'A category with this name already exists',
  })
  @Post()
  @Roles(Role.HR_ADMIN)
  create(@Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(dto);
  }

  @ApiOperation({
    summary: 'Update a criteria category',
    description: `${ACCESS.HR}\n\nOnly the fields that are sent are changed.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Category id' })
  @ApiSuccessResponse({
    type: CategoryResponseDto,
    description: 'The updated category',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid',
    403: ROLE_FORBIDDEN,
    404: 'The category does not exist',
    409: 'A category with this name already exists',
  })
  @Put(':id')
  @Roles(Role.HR_ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(id, dto);
  }

  @ApiOperation({
    summary: 'Deactivate a criteria category',
    description: `${ACCESS.HR}\n\nThe category is kept, with \`is_active\` false, and cannot be used in new criteria.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Category id' })
  @ApiSuccessResponse({ type: MessageResponseDto, description: 'Deactivated' })
  @ApiErrorResponses({
    400: INVALID_ID,
    403: ROLE_FORBIDDEN,
    404: 'The category does not exist',
    409: 'The category is already inactive',
  })
  @Delete(':id')
  @Roles(Role.HR_ADMIN)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.categoriesService.deactivate(id);
  }
}
