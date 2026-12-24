#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/16cac6b1fffa764e005dfe73a8784369b14f5e3a3a2365624cd5799e9ad288b0/contract';
import startContract from '../../snapshots/16cac6b1fffa764e005dfe73a8784369b14f5e3a3a2365624cd5799e9ad288b0/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b07d9a993cab77f9b2e7463008ded74a22c63cba8cb4a021224312ae6c8f3544/contract';
import endContract from '../../snapshots/b07d9a993cab77f9b2e7463008ded74a22c63cba8cb4a021224312ae6c8f3544/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Course',
        column: col('isComingSoon', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
