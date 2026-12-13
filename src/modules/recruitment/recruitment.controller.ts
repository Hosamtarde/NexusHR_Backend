import {
  Body,
  Controller,
  Get,
  Param,
  Query,
  ParseIntPipe,
  Post,
  Put,
  Delete,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  ACCESS,
  ApiErrorResponses,
  ApiSuccessResponse,
  INVALID_ID,
  INVALID_PAGINATION,
  RATE_LIMITED,
  ROLE_FORBIDDEN,
  UNAUTHORIZED,
} from '../../common/decorators/api-docs.decorator';
import { ApplyFormDto } from './dto/apply-form.dto';
import { ApplicationResponseDto } from './dto/application-response.dto';
import { MessageResponseDto } from '../../common/dto/api-response.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { promises as fsp } from 'fs';
import { UpdateApplicationStatusDto } from './dto/update-status.dto';
import { ScheduleInterviewDto } from './dto/schedule-interview.dto';
import { RecruitmentService } from './recruitment.service';
import { UploadCleanupInterceptor } from './upload-cleanup.interceptor';
import { ApplyDto } from './dto/apply.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/enums';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { createReadStream, existsSync } from 'fs';
import { basename, join } from 'path';

const PDF_SIGNATURE = '%PDF-';

@ApiTags('recruitment')
@Controller('recruitment')
export class RecruitmentController {
  constructor(private readonly recruitmentService: RecruitmentService) {}

  @ApiOperation({
    summary: 'Apply for a job',
    description: `${ACCESS.PUBLIC}\n\nA multipart form with the data of the applicant and the CV.`,
  })
  @ApiBody({ type: ApplyFormDto })
  @ApiSuccessResponse({
    status: 201,
    type: ApplicationResponseDto,
    description: 'The new application, with status `pending`',
  })
  @ApiErrorResponses({
    400: 'A field is invalid, or the CV is missing or is not a real PDF file',
    413: 'The CV is larger than 5 MB',
    429: 'More than 3 applications per hour',
  })
  @Post('apply')
  @Throttle({ default: { limit: 3, ttl: 3600000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('cv_file', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, callback) => {
          callback(null, `${randomUUID()}.pdf`);
        },
      }),
      fileFilter: (req, file, callback) => {
        const isPdfMimetype = file.mimetype === 'application/pdf';
        const isPdfExtension = file.originalname.toLowerCase().endsWith('.pdf');

        if (!isPdfMimetype || !isPdfExtension) {
          return callback(
            new BadRequestException('Only PDF files are allowed'),
            false,
          );
        }
        callback(null, true);
      },
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
    UploadCleanupInterceptor,
  )
  async apply(
    @Body() dto: ApplyDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('CV file is required');
    }

    await this.assertRealPdf(file.path);

    return this.recruitmentService.apply(dto, file.filename);
  }

  private async assertRealPdf(filePath: string): Promise<void> {
    const buffer = Buffer.alloc(PDF_SIGNATURE.length);
    const handle = await fsp.open(filePath, 'r');
    try {
      await handle.read(buffer, 0, PDF_SIGNATURE.length, 0);
    } finally {
      await handle.close();
    }

    if (buffer.toString('latin1') !== PDF_SIGNATURE) {
      await fsp.unlink(filePath).catch(() => undefined);
      throw new BadRequestException('The uploaded file is not a valid PDF');
    }
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'List applications', description: ACCESS.HR })
  @ApiSuccessResponse({
    type: ApplicationResponseDto,
    as: 'page',
    description: 'A page of applications, newest first',
  })
  @ApiErrorResponses({
    400: INVALID_PAGINATION,
    401: UNAUTHORIZED,
    403: ROLE_FORBIDDEN,
    429: RATE_LIMITED,
  })
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HR_ADMIN)
  findAll(@Query() paginationDto: PaginationDto) {
    return this.recruitmentService.findAll(paginationDto);
  }

  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Download the CV of an application',
    description: ACCESS.HR,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Application id' })
  @ApiResponse({
    status: 200,
    description: 'The PDF file, as an attachment',
    content: {
      'application/pdf': { schema: { type: 'string', format: 'binary' } },
    },
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    401: UNAUTHORIZED,
    403: ROLE_FORBIDDEN,
    404: 'The application does not exist, or its file is missing',
    429: RATE_LIMITED,
  })
  @Get(':id/cv')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HR_ADMIN)
  async downloadCv(@Param('id', ParseIntPipe) id: number) {
    const application = await this.recruitmentService.findOne(id);

    if (!application.cv_file) {
      throw new NotFoundException('This application has no CV file');
    }

    const filePath = join(
      process.cwd(),
      'uploads',
      basename(application.cv_file),
    );

    if (!existsSync(filePath)) {
      throw new NotFoundException('The CV file is missing from storage');
    }

    return new StreamableFile(createReadStream(filePath), {
      type: 'application/pdf',
      disposition: `attachment; filename="cv-${id}.pdf"`,
    });
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get an application', description: ACCESS.HR })
  @ApiParam({ name: 'id', type: 'integer', description: 'Application id' })
  @ApiSuccessResponse({
    type: ApplicationResponseDto,
    description: 'The application',
  })
  @ApiErrorResponses({
    400: INVALID_ID,
    401: UNAUTHORIZED,
    403: ROLE_FORBIDDEN,
    404: 'The application does not exist',
    429: RATE_LIMITED,
  })
  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HR_ADMIN)
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.recruitmentService.findOne(id);
  }

  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change the status of an application',
    description: `${ACCESS.HR}\n\nAllowed changes:\n\n- \`pending\` to \`shortlisted\` or \`rejected\`\n- \`shortlisted\` to \`rejected\`\n- \`interview_scheduled\` to \`accepted\` or \`rejected\`\n\n\`interview_scheduled\` can only be set by \`PUT /recruitment/{id}/interview\`.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Application id' })
  @ApiSuccessResponse({
    type: ApplicationResponseDto,
    description: 'The updated application',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, or this change of status is not allowed',
    401: UNAUTHORIZED,
    403: ROLE_FORBIDDEN,
    404: 'The application does not exist',
    429: RATE_LIMITED,
  })
  @Put(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HR_ADMIN)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateApplicationStatusDto,
  ) {
    return this.recruitmentService.updateStatus(id, dto.status);
  }

  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Schedule an interview',
    description: `${ACCESS.HR}\n\nFor an application that is \`shortlisted\`, or \`interview_scheduled\` to move the interview. Sets the meeting link.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Application id' })
  @ApiSuccessResponse({
    type: ApplicationResponseDto,
    description: 'The application with its interview',
  })
  @ApiErrorResponses({
    400: 'The id or the body is invalid, the time is not in the future, or the application is in another status',
    401: UNAUTHORIZED,
    403: ROLE_FORBIDDEN,
    404: 'The application does not exist',
    429: RATE_LIMITED,
  })
  @Put(':id/interview')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HR_ADMIN)
  scheduleInterview(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ScheduleInterviewDto,
  ) {
    return this.recruitmentService.scheduleInterview(id, dto);
  }

  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Delete an application',
    description: `${ACCESS.HR}\n\nThe CV file is deleted too.`,
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'Application id' })
  @ApiSuccessResponse({ type: MessageResponseDto, description: 'Deleted' })
  @ApiErrorResponses({
    400: INVALID_ID,
    401: UNAUTHORIZED,
    403: ROLE_FORBIDDEN,
    404: 'The application does not exist',
    429: RATE_LIMITED,
  })
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.HR_ADMIN)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.recruitmentService.remove(id);
  }
}
