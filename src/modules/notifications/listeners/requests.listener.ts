import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from '../notifications.service';
import { RecipientsService } from '../recipients.service';
import { NOTIFICATION_EVENTS } from '../../../common/events/notification-events';
import { NotificationType, RequestType } from '../../../common/enums/enums';

const REQUEST_LABELS: Record<string, string> = {
  [RequestType.LEAVE]: 'leave',
  [RequestType.LOAN]: 'loan',
  [RequestType.PERMISSION]: 'permission',
  [RequestType.CUSTOM]: 'custom',
};

export interface RequestEvent {
  requestId: number;
  employeeId: number;
  requestType: RequestType;
}

export interface RequestReviewedEvent extends RequestEvent {
  reviewerId: number;
  approved: boolean;
}

@Injectable()
export class RequestsListener {
  private readonly logger = new Logger(RequestsListener.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly recipients: RecipientsService,
  ) {}

  @OnEvent(NOTIFICATION_EVENTS.REQUEST_SUBMITTED)
  async onSubmitted(event: RequestEvent) {
    try {
      const [approvers, name] = await Promise.all([
        this.recipients.getApproverIds(event.employeeId),
        this.recipients.getName(event.employeeId),
      ]);

      const label = REQUEST_LABELS[event.requestType] ?? 'new';

      await this.notificationsService.createMany(
        approvers.map((userId) => ({
          user_id: userId,
          type: NotificationType.REQUEST_SUBMITTED,
          title: 'New request awaiting your decision',
          message: `${name} submitted a ${label} request.`,
          link: `/requests/${event.requestId}`,
        })),
      );
    } catch (error) {
      this.logger.error(
        `Could not notify approvers about request #${event.requestId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  @OnEvent(NOTIFICATION_EVENTS.REQUEST_REVIEWED)
  async onReviewed(event: RequestReviewedEvent) {
    try {
      const reviewer = await this.recipients.getName(event.reviewerId);
      const label = REQUEST_LABELS[event.requestType] ?? 'new';
      const verb = event.approved ? 'approved' : 'rejected';

      await this.notificationsService.create({
        user_id: event.employeeId,
        type: NotificationType.REQUEST_REVIEWED,
        title: event.approved
          ? 'Your request was approved'
          : 'Your request was rejected',
        message: `${reviewer} ${verb} your ${label} request.`,
        link: `/requests/${event.requestId}`,
      });
    } catch (error) {
      this.logger.error(
        `Could not notify employee #${event.employeeId} about request #${event.requestId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  @OnEvent(NOTIFICATION_EVENTS.REQUEST_CANCELLED)
  async onCancelled(event: RequestEvent) {
    try {
      const [approvers, name] = await Promise.all([
        this.recipients.getApproverIds(event.employeeId),
        this.recipients.getName(event.employeeId),
      ]);

      const label = REQUEST_LABELS[event.requestType] ?? 'new';

      await this.notificationsService.createMany(
        approvers.map((userId) => ({
          user_id: userId,
          type: NotificationType.REQUEST_CANCELLED,
          title: 'A request was withdrawn',
          message: `${name} withdrew a ${label} request before a decision was made.`,
        })),
      );
    } catch (error) {
      this.logger.error(
        `Could not notify approvers about cancelled request #${event.requestId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
