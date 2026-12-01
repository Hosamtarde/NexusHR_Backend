export interface ReportScope {
  /** Optional department filter (the departmentId query parameter). */
  departmentIds: number[] | null;
  /**
   * People the report may show. null for HR (everyone); for a manager, the
   * users in their reporting line (direct and indirect reports, not the
   * manager).
   */
  userIds: number[] | null;
}
