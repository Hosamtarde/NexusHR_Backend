import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from '../notifications.service';
import { NOTIFICATION_EVENTS } from '../../../common/events/notification-events';
import { NotificationType } from '../../../common/enums/enums';

export interface LeaveBalanceLowEvent {
  userId: number;
  typeName: string;
  remainingDays: number;
}

export interface ManagerChangedEvent {
  userId: number;
  employeeName: string;
  managerId: number | null;
  managerName: string | null;
  previousManagerId: number | null;
}

@Injectable()
export class MiscListener {
  private readonly logger = new Logger(MiscListener.name);

  constructor(private readonly notificationsService: NotificationsService) {}

  @OnEvent(NOTIFICATION_EVENTS.LEAVE_BALANCE_LOW)
  async onBalanceLow(event: LeaveBalanceLowEvent) {
    try {
      await this.notificationsService.create({
        user_id: event.userId,
        type: NotificationType.LEAVE_BALANCE_LOW,
        title: 'Your leave balance is running low',
        message: `You have ${event.remainingDays} day(s) left in your "${event.typeName}" balance.`,
        link: '/leave-balances/me',
      });
    } catch (error) {
      this.logger.error(
        `Could not notify user #${event.userId} about a low leave balance`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  @OnEvent(NOTIFICATION_EVENTS.MANAGER_CHANGED)
  async onManagerChanged(event: ManagerChangedEvent) {
    try {
      await this.notificationsService.create({
        user_id: event.userId,
        type: NotificationType.MANAGER_CHANGED,
        title: 'Your direct manager was updated',
        message: event.managerName
          ? `${event.managerName} is now your direct manager.`
          : 'You no longer have a direct manager. Please contact HR.',
        link: '/org-chart/me',
      });
      if (event.managerId) {
        await this.notificationsService.create({
          user_id: event.managerId,
          type: NotificationType.MANAGER_CHANGED,
          title: 'New employee in your team',
          message: `${event.employeeName} now reports to you directly.`,
          link: '/org-chart/me',
        });
      }
      if (
        event.previousManagerId &&
        event.previousManagerId !== event.managerId
      ) {
        await this.notificationsService.create({
          user_id: event.previousManagerId,
          type: NotificationType.MANAGER_CHANGED,
          title: 'Your team changed',
          message: `${event.employeeName} no longer reports to you.`,
          link: '/org-chart/me',
        });
      }
    } catch (error) {
      this.logger.error(
        `Could not notify about the manager change of user #${event.userId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
