import { Injectable } from '@nestjs/common';
import {
  type DependencyStatus,
  HEALTH_PROBE_TIMEOUT_MS,
  POSTGRES_PROBE_TIMEOUT_MS,
} from '@pokeverse/shared';
import { KafkaService } from './kafka.service';
import { PrismaService } from './prisma.service';
import { RedisService } from './redis.service';

export interface ReadinessChecks {
  readonly postgres: DependencyStatus;
  readonly redis: DependencyStatus;
  readonly kafka: DependencyStatus;
}

@Injectable()
export class InfraProbesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly kafka: KafkaService,
  ) {}

  async checkAll(): Promise<ReadinessChecks> {
    const [postgres, redis, kafka] = await Promise.all([
      this.checkPostgres(),
      this.checkRedis(),
      this.checkKafka(),
    ]);

    return { postgres, redis, kafka };
  }

  checkPostgres(): Promise<DependencyStatus> {
    return this.measureProbe(
      'PostgreSQL unreachable',
      async () => {
        await this.prisma.$queryRaw`SELECT 1`;
      },
      POSTGRES_PROBE_TIMEOUT_MS,
    );
  }

  checkRedis(): Promise<DependencyStatus> {
    return this.measureProbe('Redis unreachable', async () => {
      const pong = await this.redis.ping();
      if (pong !== 'PONG') {
        throw new Error(`Unexpected PING reply: ${pong}`);
      }
    });
  }

  checkKafka(): Promise<DependencyStatus> {
    return this.measureProbe('Kafka broker unreachable', async () => {
      const brokersCount = await this.kafka.describeCluster();
      if (brokersCount === 0) {
        throw new Error('Zero active brokers reported by cluster');
      }
    });
  }

  private async measureProbe(
    fallbackDetail: string,
    probeFn: () => Promise<void>,
    timeoutMs: number = HEALTH_PROBE_TIMEOUT_MS + 100,
  ): Promise<DependencyStatus> {
    const start = performance.now();
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      await Promise.race([
        probeFn(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(fallbackDetail)),
            timeoutMs,
          );
        }),
      ]);

      return {
        status: 'up',
        latencyMs: Math.max(0, Math.round(performance.now() - start)),
      };
    } catch {
      return {
        status: 'down',
        latencyMs: Math.max(0, Math.round(performance.now() - start)),
        detail: fallbackDetail,
      };
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }
}
