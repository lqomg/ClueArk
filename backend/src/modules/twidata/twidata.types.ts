export type TwidataUser = {
  id_str?: string;
  id?: number | string;
  screen_name?: string;
  name?: string;
  description?: string;
  profile_image_url_https?: string;
  protected?: boolean;
};

export type TwidataTweet = {
  id_str?: string;
  id?: number | string;
  full_text?: string | null;
  text?: string | null;
  tweet_created_at?: string;
  created_at?: string;
  truncated?: boolean;
  user?: TwidataUser;
  is_quote_status?: boolean;
  quoted_status?: TwidataTweet | null;
  retweeted_status?: TwidataTweet | null;
  in_reply_to_status_id_str?: string | null;
  in_reply_to_screen_name?: string | null;
  entities?: {
    urls?: Array<{ expanded_url?: string; url?: string }>;
    media?: Array<{ media_url_https?: string; media_url?: string; type?: string }>;
  };
  extended_entities?: {
    media?: Array<{ media_url_https?: string; media_url?: string; type?: string; video_info?: unknown }>;
  };
};

export type TwidataSearchOrTimelineResponse = {
  next_cursor?: string | null;
  tweets?: TwidataTweet[];
};

export type TwidataTruthMedia = {
  url?: string;
  medium?: string;
};

export type TwidataTruthPost = {
  id?: string;
  originalId?: string;
  originalUrl?: string;
  publishedAt?: string;
  postType?: string;
  title?: string;
  text?: string;
  html?: string;
  media?: TwidataTruthMedia[];
  removed?: boolean;
};

export type TwidataTruthListResponse = {
  status?: string;
  account?: string;
  count?: number;
  next_cursor?: string | null;
  data?: TwidataTruthPost[];
};

export type TwidataTruthMetaResponse = {
  status?: string;
  account?: string;
  total?: number;
  latestPublishedAt?: string | null;
};
