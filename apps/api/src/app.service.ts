import { Injectable } from '@nestjs/common';
import { PrismaService } from './core/prisma/prisma.service';

@Injectable()
export class AppService {
  private lastDbPingAt = 0;
  private lastDbStatus: 'ok' | 'degraded' = 'ok';
  private readonly DB_PING_INTERVAL_MS = 30 * 60 * 1000; // 30 minutos

  constructor(private readonly prisma: PrismaService) {}

  async keepDatabaseAwake(force = false): Promise<'ok' | 'degraded'> {
    const now = Date.now();
    if (!force && now - this.lastDbPingAt < this.DB_PING_INTERVAL_MS) {
      return this.lastDbStatus;
    }

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      this.lastDbPingAt = now;
      this.lastDbStatus = 'ok';
    } catch {
      this.lastDbStatus = 'degraded';
    }
    return this.lastDbStatus;
  }

  async getRoot() {
    const dbStatus = await this.keepDatabaseAwake(false);
    return {
      name: 'KUNA Platform',
      message: 'Bienvenido a la API de KUNA',
      version: '0.1.0',
      status: 'running',
      databaseStatus: dbStatus,
    };
  }

  async getHealth() {
    const dbStatus = await this.keepDatabaseAwake(false);
    return {
      status: 'ok',
      application: 'KUNA Platform',
      version: '0.1.0',
      environment: process.env.NODE_ENV,
      database: process.env.DATABASE_NAME,
      databaseStatus: dbStatus,
      timestamp: new Date().toISOString(),
    };
  }
}
