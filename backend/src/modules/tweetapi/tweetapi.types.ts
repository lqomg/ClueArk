export type TweetApiUser = {
  id?: string | number;
  username?: string;
  name?: string;
  bio?: string;
  avatar?: string | null;
  isProtected?: boolean;
};

export type TweetApiMedia = {
  url?: string | null;
  thumbnailUrl?: string | null;
  type?: string | null;
};

export type TweetApiUrlEntity = {
  url?: string;
  expandedUrl?: string;
  displayUrl?: string;
};

export type TweetApiTweet = {
  id?: string | number;
  text?: string | null;
  fullText?: string | null;
  createdAt?: string | null;
  type?: string | null;
  author?: TweetApiUser | null;
  replyTo?: {
    id?: string | number | null;
    username?: string | null;
    screenName?: string | null;
  } | null;
  quotedTweet?: TweetApiTweet | null;
  retweetedTweet?: TweetApiTweet | null;
  media?: TweetApiMedia[] | null;
  urls?: Array<string | TweetApiUrlEntity> | null;
};

export type TweetApiUserResponse = {
  data?: TweetApiUser | null;
};

export type TweetApiTweetsResponse = {
  data?: TweetApiTweet[] | null;
  pagination?: {
    nextCursor?: string | null;
    prevCursor?: string | null;
  } | null;
};
