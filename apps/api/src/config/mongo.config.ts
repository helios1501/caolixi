/**
 * MongoDB connection configuration.
 *
 * The API never hardcodes a connection string. Everything is resolved from
 * environment variables so the same build can run against a local MongoDB or
 * a hosted (Atlas / Railway / etc.) cluster.
 *
 * Resolution order for the connection URI:
 *  1. `MONGODB_URI` that already contains a scheme (`mongodb://` or
 *     `mongodb+srv://`) is used verbatim as the full connection string.
 *  2. Otherwise the URI is assembled from the discrete parts below.
 */

export interface MongoEnv {
  /** Full connection string, or a bare host when no scheme is present. */
  MONGODB_URI?: string | undefined;
  MONGODB_USERNAME?: string | undefined;
  MONGODB_PASSWORD?: string | undefined;
  /** Cluster host, e.g. `cluster0.ab1cd.mongodb.net`. */
  MONGODB_HOST?: string | undefined;
  MONGODB_PORT?: string | undefined;
  /** Database name. Defaults to `tet2027`. */
  MONGODB_DATABASE?: string | undefined;
  /** `mongodb+srv` for hosted clusters, `mongodb` for a plain server. */
  MONGODB_PROTOCOL?: string | undefined;
  /** Extra query string, without the leading `?`. */
  MONGODB_OPTIONS?: string | undefined;
  /** Authentication database. */
  MONGODB_AUTH_SOURCE?: string | undefined;
}

const DEFAULT_DATABASE = 'tet2027';
const DEFAULT_PROTOCOL = 'mongodb+srv';
const DEFAULT_SRV_OPTIONS = 'retryWrites=true&w=majority';

function trimmed(value: string | undefined): string {
  return (value ?? '').trim();
}

/**
 * Builds a MongoDB connection URI from environment variables.
 *
 * Throws when the configuration is incomplete so the app fails fast at boot
 * instead of silently connecting to a local database.
 */
export function buildMongoUri(env: MongoEnv): string {
  const explicitUri = trimmed(env.MONGODB_URI);

  // A complete connection string always wins.
  if (explicitUri.includes('://')) {
    return explicitUri;
  }

  const host = trimmed(env.MONGODB_HOST) || explicitUri;
  if (!host) {
    throw new Error(
      'MongoDB is not configured: set MONGODB_URI or MONGODB_HOST (plus MONGODB_USERNAME / MONGODB_PASSWORD).',
    );
  }

  const username = trimmed(env.MONGODB_USERNAME);
  const password = trimmed(env.MONGODB_PASSWORD);
  if (Boolean(username) !== Boolean(password)) {
    throw new Error(
      'MongoDB credentials are incomplete: set both MONGODB_USERNAME and MONGODB_PASSWORD.',
    );
  }

  const protocol = trimmed(env.MONGODB_PROTOCOL) || DEFAULT_PROTOCOL;
  const database = trimmed(env.MONGODB_DATABASE) || DEFAULT_DATABASE;

  // Only the plain `mongodb` scheme takes a port; `mongodb+srv` resolves the
  // host and port through DNS.
  const port = trimmed(env.MONGODB_PORT);
  const hostWithPort =
    protocol === 'mongodb+srv' || !port || /:\d+$/.test(host)
      ? host
      : `${host}:${port}`;

  const credentials = username
    ? `${encodeURIComponent(username)}:${encodeURIComponent(password)}@`
    : '';

  const params = new URLSearchParams();
  const options = trimmed(env.MONGODB_OPTIONS);
  if (options) {
    for (const pair of options.split('&')) {
      if (!pair) continue;
      const [key, value = ''] = pair.split('=');
      if (!key) continue;
      params.append(key, value);
    }
  } else if (protocol === 'mongodb+srv') {
    for (const pair of DEFAULT_SRV_OPTIONS.split('&')) {
      const [key, value = ''] = pair.split('=');
      params.append(key, value);
    }
  }
  const authSource = trimmed(env.MONGODB_AUTH_SOURCE);
  if (authSource) {
    params.append('authSource', authSource);
  }

  const query = params.toString();
  return `${protocol}://${credentials}${hostWithPort}/${database}${query ? `?${query}` : ''}`;
}

/**
 * Human readable description of the connection target, safe to log.
 * Never contains the password.
 */
export function describeMongoTarget(env: MongoEnv): string {
  const uri = buildMongoUri(env);
  try {
    const parsed = new URL(uri);
    const user = parsed.username ? `${decodeURIComponent(parsed.username)}@` : '';
    return `${parsed.protocol}//${user}${parsed.host}${parsed.pathname}`;
  } catch {
    return 'mongodb://<invalid-uri>';
  }
}
