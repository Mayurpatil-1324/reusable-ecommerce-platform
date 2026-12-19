import mongoose from 'mongoose';
import type { Connection } from 'mongoose';
import type { Logger } from '../logging/logger.js';

export interface DatabaseConfig {
  uri: string;
  dbName?: string;
  clientId: string;
  serverSelectionTimeoutMS?: number;
  autoIndex?: boolean;
}

export interface DatabaseManager {
  connection: Connection;
  connect(): Promise<Connection>;
  disconnect(): Promise<void>;
  isReady(): boolean;
  getStatus(): 'disconnected' | 'connected' | 'connecting' | 'disconnecting';
}

const READY_STATE_LABELS: Record<number, DatabaseManager['getStatus'] extends () => infer R ? R : never> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Manages a dedicated Mongoose connection for a single client deployment.
 * Intentionally NOT a shared multi-tenant connection pool.
 */
export function createDatabaseManager(
  config: DatabaseConfig,
  logger: Logger,
  mongooseInstance: typeof mongoose = mongoose,
): DatabaseManager {
  const connection = mongooseInstance.connection;

  return {
    connection,

    async connect(): Promise<Connection> {
      try {
        await mongooseInstance.connect(config.uri, {
          dbName: config.dbName,
          serverSelectionTimeoutMS: config.serverSelectionTimeoutMS ?? 5000,
          autoIndex: config.autoIndex ?? false,
        });
        logger.info(
          { clientId: config.clientId, dbName: connection.name },
          'Connected to dedicated client MongoDB database',
        );
        return connection;
      } catch (err) {
        logger.error(
          { clientId: config.clientId, err: err instanceof Error ? err.message : String(err) },
          'Failed to connect to MongoDB database',
        );
        throw err;
      }
    },

    async disconnect(): Promise<void> {
      if (connection.readyState === 0) return;
      await mongooseInstance.disconnect();
      logger.info({ clientId: config.clientId }, 'Disconnected from MongoDB database');
    },

    isReady(): boolean {
      return connection.readyState === 1;
    },

    getStatus() {
      return READY_STATE_LABELS[connection.readyState] ?? 'disconnected';
    },
  };
}
