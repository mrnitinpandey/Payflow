import 'dotenv/config';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis({
  host: process.env.REDIS_HOST || 'localhost',
  port: Number(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
});

const webhookWorker = new Worker(
  'webhooks',
  async (job) => {
    console.log(`[Worker] Processing webhook job ${job.id}:`, job.name);
  },
  { connection },
);

webhookWorker.on('failed', (job, err) => {
  console.error(`[Worker] Job ${job?.id} failed:`, err.message);
});

console.log('PayFlow Worker started and listening on queues...');
