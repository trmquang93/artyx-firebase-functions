import { HttpsError } from 'firebase-functions/v2/https';
import fetch from 'node-fetch';
import { RUNPOD_API_KEY, RUNPOD_BASE_URL, POLLING_CONFIG, RATE_LIMITS } from '../config';
import { RunPodJobResponse, UnifiedAIImageRequest, FirebaseRequest, UserUsage } from '../types';
import { checkRateLimit, logRunPodUsage, getUserCurrentUsage } from './usageService';

/**
 * Process image using RunPod AI with unified parameters
 */
export async function processImageWithRunPod(request: FirebaseRequest<UnifiedAIImageRequest>) {
  try {
    const { data, auth } = request;
    
    // Validate authentication
    if (!auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    // Extract unified parameters - model is used as task for RunPod
    const { model: task, prompt, images, steps = 25, guidanceScale = 7.5, strength = 0.8, seed } = data;
    
    if (!task || !prompt) {
      throw new HttpsError('invalid-argument', 'Missing required parameters: model (task), prompt');
    }

    if (!images || images.length === 0) {
      throw new HttpsError('invalid-argument', 'At least one image must be provided');
    }

    // Validate task type
    const validTasks = ['edit', 'background_replacement', 'generate', 'health'];
    if (!validTasks.includes(task)) {
      throw new HttpsError('invalid-argument', `Invalid task. Must be one of: ${validTasks.join(', ')}`);
    }

    const userId = auth.uid;
    console.log(`RunPod request from user: ${userId}, task: ${task}`);

    // Check rate limiting (reuse existing system)
    await checkRateLimit(userId);

    // Validate RunPod API key
    if (!RUNPOD_API_KEY.value()) {
      console.error('RunPod API key not configured');
      throw new HttpsError('internal', 'Service configuration error');
    }

    // Use first image from images array for RunPod processing
    const image = images[0];
    const imageBuffer = Buffer.from(image, 'base64');
    if (imageBuffer.length > 10 * 1024 * 1024) { // 10MB limit
      throw new HttpsError('invalid-argument', 'Image too large (max 10MB)');
    }
    console.log(`Processing image for user: ${userId} (${imageBuffer.length} bytes)`);

    // Prepare RunPod request payload using unified parameters
    const runPodPayload: any = {
      input: {
        task,
        prompt,
        image,
        num_inference_steps: steps,
        guidance_scale: guidanceScale,
        strength,
        ...(seed && { seed }),
      }
    };

    console.log(`Calling RunPod API with task: ${task}, prompt: ${prompt.substring(0, 50)}...`);

    // Start RunPod job
    const jobResponse = await fetch(`${RUNPOD_BASE_URL}/run`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RUNPOD_API_KEY.value().trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(runPodPayload),
    });

    if (!jobResponse.ok) {
      const errorText = await jobResponse.text();
      console.error(`RunPod API error (${jobResponse.status}):`, errorText);
      
      if (jobResponse.status === 401) {
        throw new HttpsError('internal', 'Service authentication error');
      } else if (jobResponse.status === 429) {
        throw new HttpsError('resource-exhausted', 'Service rate limit exceeded');
      } else if (jobResponse.status >= 500) {
        throw new HttpsError('internal', 'Service temporarily unavailable');
      } else {
        throw new HttpsError('invalid-argument', 'Invalid request parameters');
      }
    }

    const jobData = await jobResponse.json() as { id: string; status: string };
    const jobId = jobData.id;

    console.log(`RunPod job started: ${jobId}`);

    // Poll for job completion
    const result = await pollRunPodJob(jobId);

    // Log successful usage
    await logRunPodUsage(userId, task, result.executionTime || 0);

    console.log(`RunPod job completed successfully for user: ${userId}`);

    return {
      success: true,
      jobId,
      result: result.output,
      metadata: {
        executionTime: result.executionTime,
        delayTime: result.delayTime,
        task,
        prompt,
      }
    };

  } catch (error) {
    console.error('RunPod processing error:', error);
    
    if (error instanceof HttpsError) {
      throw error;
    }
    
    console.error('Unexpected error in processImageWithRunPod:', error);
    throw new HttpsError('internal', 'Image processing failed');
  }
}

/**
 * Get RunPod service health and user limits
 */
export async function getRunPodStatus(request: FirebaseRequest) {
  try {
    const { auth } = request;
    
    if (!auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    // Check RunPod health
    const healthResponse = await fetch(`${RUNPOD_BASE_URL}/run`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RUNPOD_API_KEY.value().trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: { task: 'health' }
      }),
    });

    const isHealthy = healthResponse.ok;
    
    // Get user usage
    const userId = auth.uid;
    const usage = await getUserCurrentUsage(userId);

    return {
      success: true,
      runpodStatus: isHealthy ? 'healthy' : 'unavailable',
      userUsage: usage,
      availableTasks: ['edit', 'background_replacement', 'generate'],
      processingTime: '3-8 seconds typical',
      endpoint: RUNPOD_BASE_URL,
    };

  } catch (error) {
    console.error('RunPod status check error:', error);
    
    return {
      success: false,
      runpodStatus: 'error',
      error: 'Failed to check service status',
    };
  }
}

/**
 * Poll RunPod job until completion with exponential backoff
 */
export async function pollRunPodJob(jobId: string): Promise<RunPodJobResponse> {
  const startTime = Date.now();
  let attempt = 0;

  while (attempt < POLLING_CONFIG.maxAttempts) {
    try {
      const response = await fetch(`${RUNPOD_BASE_URL}/status/${jobId}`, {
        headers: {
          'Authorization': `Bearer ${RUNPOD_API_KEY.value().trim()}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Status check failed: ${response.status}`);
      }

      const jobData = await response.json() as RunPodJobResponse;
      
      console.log(`Job ${jobId} status: ${jobData.status} (attempt ${attempt + 1})`);

      if (jobData.status === 'COMPLETED') {
        console.log(`Job ${jobId} completed in ${jobData.executionTime}ms`);
        return jobData;
      }

      if (jobData.status === 'FAILED') {
        throw new HttpsError('internal', `RunPod job failed: ${jobData.error || 'Unknown error'}`);
      }

      // Check total timeout
      if (Date.now() - startTime > POLLING_CONFIG.timeoutMs) {
        throw new HttpsError('deadline-exceeded', 'Image processing timed out');
      }

      // Wait before next poll (with slight exponential backoff)
      const waitTime = POLLING_CONFIG.intervalMs + (attempt * 1000);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      
      attempt++;

    } catch (error) {
      if (error instanceof HttpsError) {
        throw error;
      }
      
      console.error(`Polling error for job ${jobId}:`, error);
      
      // Retry a few times for network errors
      if (attempt < 3) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        attempt++;
        continue;
      }
      
      throw new HttpsError('internal', 'Failed to check job status');
    }
  }

  throw new HttpsError('deadline-exceeded', 'Job polling exceeded maximum attempts');
}