type Pages = { fetch: (request: Request) => Response | Promise<Response> };

export type Env = {
  ASSETS: Pages;
  APP_ID: string;
  APP_PRIVATE_KEY: string;
  WEBHOOK_SECRET: string;
  APP_CLIENT_ID: string;
  APP_CLIENT_SECRET: string;
  INTERNAL_APP_ID?: string;
  INTERNAL_APP_PRIVATE_KEY?: string;
};
