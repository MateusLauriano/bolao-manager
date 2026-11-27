const defaultPort = 3000;

export interface Environment {
  host: string;
  port: number;
  nodeEnv: 'development' | 'production' | 'test';
}

function parsePort(value: string | undefined): number {
  if (value === undefined) return defaultPort;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  return port;
}

function parseNodeEnvironment(value: string | undefined): Environment['nodeEnv'] {
  if (value === 'production' || value === 'test') return value;
  return 'development';
}

export function loadEnvironment(source: NodeJS.ProcessEnv = process.env): Environment {
  const nodeEnv = parseNodeEnvironment(source.NODE_ENV);
  return {
    host: source.HOST ?? (nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1'),
    port: parsePort(source.PORT),
    nodeEnv,
  };
}
