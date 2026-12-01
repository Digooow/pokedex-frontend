import { InfraProbesService } from './infra-probes.service';
import type { KafkaService } from './kafka.service';
import type { PrismaService } from './prisma.service';
import type { RedisService } from './redis.service';

describe('InfraProbesService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('probes postgres, redis, and kafka health independently', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as PrismaService;
    const redis = {
      ping: jest.fn().mockResolvedValue('PONG'),
    } as unknown as RedisService;
    const kafka = {
      describeCluster: jest.fn().mockResolvedValue(1),
    } as unknown as KafkaService;

    const probes = new InfraProbesService(prisma, redis, kafka);

    const healthy = await probes.checkAll();
    expect(healthy.postgres.status).toBe('up');
    expect(healthy.redis.status).toBe('up');
    expect(healthy.kafka.status).toBe('up');

    (redis.ping as jest.Mock).mockResolvedValueOnce('UNEXPECTED');
    (kafka.describeCluster as jest.Mock).mockResolvedValueOnce(0);

    const degraded = await probes.checkAll();
    expect(degraded.redis.status).toBe('down');
    expect(degraded.kafka.status).toBe('down');
  });
});
