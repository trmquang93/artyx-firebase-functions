import { onCall } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';

// Import services
import { generateImage as falGenerateImage } from './services/falAiService';
import { processImageWithRunPod as runpodProcess, getRunPodStatus as runpodStatus } from './services/runPodService';
import { processImageWithFlux as fluxProcess, getFluxStatus as fluxStatus } from './services/fluxService';
import { getUserCurrentUsage } from './services/usageService';

// Import configuration
import { FAL_AI_API_KEY, RUNPOD_API_KEY, FUNCTION_CONFIG, RATE_LIMITS } from './config';

// Initialize Firebase Admin
admin.initializeApp();

/**
 * Generate image using fal.ai API with rate limiting and security
 */
export const generateImage = onCall(
  {
    region: FUNCTION_CONFIG.region,
    memory: FUNCTION_CONFIG.memory,
    timeoutSeconds: FUNCTION_CONFIG.timeoutSeconds,
    secrets: [FAL_AI_API_KEY],
  },
  falGenerateImage
);

/**
 * Process image using RunPod AI with comprehensive error handling and job polling
 */
export const processImageWithRunPod = onCall(
  {
    region: FUNCTION_CONFIG.region,
    memory: FUNCTION_CONFIG.memory,
    timeoutSeconds: FUNCTION_CONFIG.timeoutSeconds,
    secrets: [RUNPOD_API_KEY],
  },
  runpodProcess
);

/**
 * Get RunPod service health and user limits
 */
export const getRunPodStatus = onCall(
  {
    region: FUNCTION_CONFIG.region,
    secrets: [RUNPOD_API_KEY],
  },
  runpodStatus
);

/**
 * Health check endpoint for monitoring
 */
export const ping = onCall(
  {
    region: FUNCTION_CONFIG.region,
  },
  async (request) => {
    const { auth } = request;
    return {
      success: true,
      timestamp: new Date().toISOString(),
      version: '2.0.0',
      authenticated: !!auth,
    };
  }
);

/**
 * Get user usage statistics
 */
export const getUserUsage = onCall(
  {
    region: FUNCTION_CONFIG.region,
  },
  async (request) => {
    try {
      const { auth } = request;
      
      if (!auth) {
        throw new Error('User must be authenticated');
      }

      const userId = auth.uid;
      const usage = await getUserCurrentUsage(userId);

      return {
        success: true,
        usage: {
          today: usage.today,
          limit: usage.limit,
          resetTime: usage.resetTime,
        },
      };

    } catch (error) {
      console.error('Get usage error:', error);
      
      throw new Error('Failed to get usage');
    }
  }
);

/**
 * Process image using FLUX.1 Kontext-dev with advanced text-based editing
 */
export const processImageWithFlux = onCall(
  {
    region: FUNCTION_CONFIG.region,
    memory: FUNCTION_CONFIG.memory,
    timeoutSeconds: FUNCTION_CONFIG.timeoutSeconds,
    secrets: [RUNPOD_API_KEY],
  },
  fluxProcess
);

/**
 * Get FLUX service health and user limits
 */
export const getFluxStatus = onCall(
  {
    region: FUNCTION_CONFIG.region,
    secrets: [RUNPOD_API_KEY],
  },
  fluxStatus
);