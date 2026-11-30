import { IsIn } from 'class-validator';
import { MONITOR_NOTIFY_POLICIES } from '../monitor-track.types';

export class PatchMonitorNotifyPolicyDto {
  @IsIn([...MONITOR_NOTIFY_POLICIES])
  notifyPolicy!: (typeof MONITOR_NOTIFY_POLICIES)[number];
}
