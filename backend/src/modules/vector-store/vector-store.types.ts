export type FeedItemPayload = {
  /** Mongo feed_items._id; map search hits back to business IDs */
  feedItemId?: string;
  sourceId: string;
  publishedAt: number;
  title: string;
  link: string;
  itemKey: string;
  embeddingKind: 'title' | 'full';
  clusterId?: string | null;
};

export type MonitorPayload = {
  /** Mongo monitors._id; map search hits back to business IDs */
  monitorId?: string;
  userId: string;
  sourceIds: string[];
  minCosine: number;
  deletedAt: string | null;
};

export type SourceProfilePayload = {
  /** Mongo sources._id; map search hits back to business IDs */
  sourceId?: string;
  kind: string;
  displayName: string;
  sourceRole: string;
  tags: string[];
  geoMarkets: string[];
  verticals: string[];
  industries: string[];
  languages: string[];
  contentTypes: string[];
  updateCadence: string;
  audience: string;
  enabled: boolean;
  deletedAt: string | null;
};

export type ScoredFeedHit = {
  feedItemId: string;
  score: number;
  payload: FeedItemPayload;
};

export type ScoredSourceProfileHit = {
  sourceId: string;
  score: number;
  payload: SourceProfilePayload;
};

export type MonitorFacetPayload = {
  facetId: string;
  monitorId: string;
  userId: string;
  kind: 'intent' | 'event' | 'entity';
  minCosine: number;
  deletedAt: string | null;
};
