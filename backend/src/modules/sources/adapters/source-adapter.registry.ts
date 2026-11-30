import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { SourceKind } from '../source-kind';
import { SOURCE_KINDS } from '../source-kind';
import {
  SOURCE_INGEST_ADAPTERS,
  type SourceIngestAdapter,
} from './source-ingest.adapter';
import type { SourceFormMeta } from './source-form.meta';

@Injectable()
export class SourceAdapterRegistry implements OnModuleInit {
  private readonly byKind = new Map<SourceKind, SourceIngestAdapter>();

  constructor(
    @Inject(SOURCE_INGEST_ADAPTERS)
    private readonly adapters: SourceIngestAdapter[],
  ) {}

  onModuleInit(): void {
    for (const adapter of this.adapters ?? []) {
      this.register(adapter);
    }
    for (const kind of SOURCE_KINDS) {
      if (!this.byKind.has(kind)) {
        throw new Error(`source_adapter_missing kind=${kind}`);
      }
    }
  }

  register(adapter: SourceIngestAdapter): void {
    if (this.byKind.has(adapter.kind)) {
      throw new Error(`source_adapter_duplicate kind=${adapter.kind}`);
    }
    this.byKind.set(adapter.kind, adapter);
  }

  get(kind: string): SourceIngestAdapter {
    const adapter = this.byKind.get(kind as SourceKind);
    if (!adapter) {
      throw new Error(`source_adapter_unknown kind=${kind}`);
    }
    return adapter;
  }

  tryGet(kind: string): SourceIngestAdapter | null {
    return this.byKind.get(kind as SourceKind) ?? null;
  }

  list(): SourceIngestAdapter[] {
    return [...this.byKind.values()];
  }

  formMetas(): SourceFormMeta[] {
    return this.list().map((a) => a.formMeta);
  }

  /** Kinds that use source_poll job type (rss/web today). */
  pollKinds(): SourceKind[] {
    return this.list()
      .filter((a) => a.formMeta.jobType === 'source_poll')
      .map((a) => a.kind);
  }

  /** Kinds that use crawl_social job type. */
  socialCrawlKinds(): SourceKind[] {
    return this.list()
      .filter((a) => a.formMeta.jobType === 'crawl_social')
      .map((a) => a.kind);
  }
}
