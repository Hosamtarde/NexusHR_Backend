import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedLeaveTypes1790702573220 implements MigrationInterface {
  name = 'SeedLeaveTypes1790702573220';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO \`leave_types\` (\`type_name\`, \`payment_type\`, \`default_days\`) VALUES
        ('Annual Leave', 'paid', 21),
        ('Sick Leave', 'paid', 14),
        ('Emergency Leave', 'paid', 5),
        ('Unpaid Leave', 'unpaid', 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM \`leave_types\`
      WHERE \`type_name\` IN (
        'Annual Leave', 'Sick Leave', 'Emergency Leave', 'Unpaid Leave'
      )
    `);
  }
}