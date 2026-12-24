#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/16cac6b1fffa764e005dfe73a8784369b14f5e3a3a2365624cd5799e9ad288b0/contract';
import endContract from '../../snapshots/16cac6b1fffa764e005dfe73a8784369b14f5e3a3a2365624cd5799e9ad288b0/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8e870e887f68973e6d923bfd7889d9ebbcd3ba5ff0082a59ff63a1868206edb4/contract';
import startContract from '../../snapshots/8e870e887f68973e6d923bfd7889d9ebbcd3ba5ff0082a59ff63a1868206edb4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Batch',
        column: col('whatsappGroupUrl', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
