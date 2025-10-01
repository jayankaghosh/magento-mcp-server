import { config } from 'dotenv';
import { z } from 'zod';

config();

const configSchema = z.object({
  MAGENTO_BASE_URL: z.string().url('Invalid Magento base URL'),
  MAGENTO_ACCESS_TOKEN: z.string().min(1, 'Magento access token is required'),
  RATE_LIMIT: z.string().optional().default('10').transform(Number),
  PORT: z.string().optional().default('3000').transform(Number),
  HOST: z.string().optional().default('0.0.0.0'),
});

const parseConfig = () => {
  try {
    return configSchema.parse(process.env);
  } catch (error) {
    console.error('Configuration validation failed:');
    if (error instanceof z.ZodError) {
      error.errors.forEach(err => {
        console.error(`- ${err.path.join('.')}: ${err.message}`);
      });
    }
    process.exit(1);
  }
};

export const CONFIG = parseConfig();
