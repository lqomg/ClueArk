import { Module } from '@nestjs/common';
import { OBJECT_STORAGE } from './object-storage.types';
import { R2ObjectStorageService } from './r2-object-storage.service';

@Module({
  providers: [{ provide: OBJECT_STORAGE, useClass: R2ObjectStorageService }],
  exports: [OBJECT_STORAGE],
})
export class ObjectStorageModule {}
