/** Fastify type augmentation for the decorated metrics instance. */

import type { Metrics } from './metrics.js';

declare module 'fastify' {
  interface FastifyInstance {
    metrics: Metrics;
  }
  interface FastifyRequest {
    /** Set by the /me auth guard. */
    userId: string;
  }
}

export {};
