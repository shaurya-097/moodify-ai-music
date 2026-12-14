declare module "yt-search" {
  interface YtsVideoResult {
    videoId: string;
    url: string;
    title: string;
    description: string;
    image: string;
    thumbnail: string;
    seconds: number;
    timestamp: string;
    duration: {
      seconds: number;
      timestamp: string;
    };
    ago: string;
    views: number;
    author: {
      name: string;
      url: string;
    };
  }

  interface YtsSearchResult {
    videos: YtsVideoResult[];
  }

  function yts(query: string | { query: string; hl?: string; gl?: string }): Promise<YtsSearchResult>;
  export = yts;
}
