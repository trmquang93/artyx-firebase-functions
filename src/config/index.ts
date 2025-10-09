import { defineSecret } from 'firebase-functions/params';

// fal.ai API configuration using secrets
export const FAL_AI_API_KEY = defineSecret('FAL_AI_API_KEY');
export const FAL_AI_BASE_URL = 'https://fal.run';

// RunPod API configuration using secrets - UPDATED ENDPOINT
export const RUNPOD_API_KEY = defineSecret('RUNPOD_API_KEY');
export const RUNPOD_BASE_URL = 'https://api.runpod.ai/v2/jfv3n4ua4haq2y'; // Qwen image processing endpoint

// FLUX.1 Kontext-dev API configuration using same RunPod API key
export const FLUX_BASE_URL = 'https://api.runpod.ai/v2/sf38w3d4v2ce9k'; // FLUX.1 Kontext-dev endpoint

// Rate limiting configuration
export const RATE_LIMITS = {
  free: { requests: 10, period: 24 * 60 * 60 * 1000 }, // 10 requests per day
  premium: { requests: 100, period: 24 * 60 * 60 * 1000 }, // 100 requests per day
};

// RunPod job polling configuration
export const POLLING_CONFIG = {
  maxAttempts: 30,        // 30 attempts = 3 minutes max wait time
  intervalMs: 6000,       // 6 seconds between polls
  timeoutMs: 180000,      // 3 minute total timeout for real AI processing
};

// Firebase Functions configuration
export const FUNCTION_CONFIG = {
  region: 'us-central1',
  memory: '1GiB' as const,
  timeoutSeconds: 300, // 5 minutes timeout for image generation
};