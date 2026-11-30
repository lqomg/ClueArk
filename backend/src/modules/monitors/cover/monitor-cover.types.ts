/** 3:2 cover canvas (px) */
export const MONITOR_COVER_WIDTH = 1200;
export const MONITOR_COVER_HEIGHT = 800;

export type MonitorCoverPalette = {
  id: string;
  bg: string;
  fg: string;
  muted: string;
  accent: string;
  panel: string;
};

export type MonitorCoverLayoutId =
  | 'ink_editorial'
  | 'split_field'
  | 'horizon_band'
  | 'paper_rule'
  | 'diagonal_cut'
  | 'bold_block'
  | 'night_ribbon'
  | 'brand_ember';

export type MonitorCoverPlan = {
  layoutId: MonitorCoverLayoutId;
  palette: MonitorCoverPalette;
  seed: number;
};
