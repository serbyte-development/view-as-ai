const configuredOrigin = new URL(process.env.SITE_ORIGIN ?? "https://www.alderformdesign.com");
if (
  !["https:", "http:"].includes(configuredOrigin.protocol) ||
  configuredOrigin.username ||
  configuredOrigin.password ||
  configuredOrigin.pathname !== "/" ||
  configuredOrigin.search ||
  configuredOrigin.hash
) {
  throw new Error(
    "SITE_ORIGIN must be an HTTP(S) origin without a path, credentials, query, or fragment.",
  );
}

export const siteOrigin = configuredOrigin.origin;
