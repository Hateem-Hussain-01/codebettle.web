#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/8e870e887f68973e6d923bfd7889d9ebbcd3ba5ff0082a59ff63a1868206edb4/contract';
import endContract from '../../snapshots/8e870e887f68973e6d923bfd7889d9ebbcd3ba5ff0082a59ff63a1868206edb4/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f49bc76c869052d79ae6a1222fe7c34eef4eb777c321e3385c8859f54e436a54/contract';
import startContract from '../../snapshots/f49bc76c869052d79ae6a1222fe7c34eef4eb777c321e3385c8859f54e436a54/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'CertificateRequest',
        columns: [
          col('batch', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('certificateId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('courseId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('decidedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('decidedBy', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('requestedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('pending'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('studentName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'CertificateRequest_status_check_19a2b525',
            sql`"status" IN ('pending', 'approved', 'rejected')`,
          ),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CertificateRequest',
        index: 'CertificateRequest_email_status_idx_503176b9',
        columns: ['email', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CertificateRequest',
        index: 'CertificateRequest_status_requestedAt_idx_27ce3e29',
        columns: ['status', 'requestedAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
