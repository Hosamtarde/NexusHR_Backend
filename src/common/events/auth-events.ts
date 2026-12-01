export const AUTH_EVENTS = {
  /** A user's account status or role changed: cached sessions are stale. */
  USER_ACCESS_CHANGED: 'auth.userAccessChanged',
} as const;

export interface UserAccessChangedEvent {
  userId: number;
}
