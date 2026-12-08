import { PrismaClient } from '@prisma/client';

/**
 * Database access boundary wrapping stable Prisma ORM for MySQL (AD-004a).
 * Modules access data only through repository interfaces using this managed client.
 */
export interface IDatabaseHealth {
  status: 'connected' | 'not_connected';
  provider: 'mysql';
  orm: 'prisma';
  detail?: string;
}

class DatabaseBoundary {
  private client: PrismaClient | null = null;

  public getClient(): PrismaClient {
    if (!this.client) {
      this.client = new PrismaClient();
    }
    return this.client;
  }

  public async checkHealth(): Promise<IDatabaseHealth> {
    try {
      const client = this.getClient();
      await client.$queryRaw`SELECT 1`;
      return {
        status: 'connected',
        provider: 'mysql',
        orm: 'prisma',
      };
    } catch {
      return {
        status: 'not_connected',
        provider: 'mysql',
        orm: 'prisma',
        detail: 'MySQL instance unreachable or not yet configured',
      };
    }
  }

  public async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.$disconnect();
      this.client = null;
    }
  }
}

export const databaseBoundary = new DatabaseBoundary();
