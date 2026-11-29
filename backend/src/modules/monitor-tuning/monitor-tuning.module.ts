import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  MonitorTuningProfile,
  MonitorTuningProfileSchema,
} from './schemas/monitor-tuning-profile.schema';
import { MonitorTuningService } from './monitor-tuning.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MonitorTuningProfile.name, schema: MonitorTuningProfileSchema },
    ]),
  ],
  providers: [MonitorTuningService],
  exports: [MonitorTuningService],
})
export class MonitorTuningModule {}

