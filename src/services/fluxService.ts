import { HttpsError } from 'firebase-functions/v2/https';
import fetch from 'node-fetch';
import { RUNPOD_API_KEY, FLUX_BASE_URL, POLLING_CONFIG } from '../config';
import { RunPodJobResponse, UnifiedAIImageRequest, FirebaseRequest } from '../types';
import { checkRateLimit, logRunPodUsage, getUserCurrentUsage } from './usageService';

/**
 * Process image using FLUX.1 Kontext-dev with text-based image editing capabilities
 */
export async function processImageWithFlux(request: FirebaseRequest<UnifiedAIImageRequest>) {
  try {
    const { data, auth } = request;
    
    // Validate authentication
    if (!auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    // Extract unified parameters - model is used as task for FLUX (same as Qwen pattern)
    const { model: task, prompt, images, steps = 50, guidanceScale = 2.5, strength = 0.8, seed } = data;
    
    if (!task || !prompt) {
      throw new HttpsError('invalid-argument', 'Missing required parameters: model (task), prompt');
    }

    if (!images || images.length === 0) {
      throw new HttpsError('invalid-argument', 'At least one image must be provided');
    }

    // Validate task type (same validation pattern as Qwen)
    const validTasks = ['edit', 'generate', 'health'];
    if (!validTasks.includes(task)) {
      throw new HttpsError('invalid-argument', `Invalid task. Must be one of: ${validTasks.join(', ')}`);
    }

    const userId = auth.uid;
    console.log(`FLUX request from user: ${userId}, task: ${task}`);

    // Check rate limiting (reuse existing system)
    await checkRateLimit(userId);

    // Validate RunPod API key
    if (!RUNPOD_API_KEY.value()) {
      console.error('RunPod API key not configured');
      throw new HttpsError('internal', 'Service configuration error');
    }

    // Use first image from images array for FLUX processing (same as Qwen pattern)
    const image = images[0];
    const imageBuffer = Buffer.from(image, 'base64');
    if (imageBuffer.length > 10 * 1024 * 1024) { // 10MB limit (same as Qwen)
      throw new HttpsError('invalid-argument', 'Image too large (max 10MB)');
    }
    console.log(`Processing image for user: ${userId} (${imageBuffer.length} bytes)`);

    // Prepare FLUX RunPod request payload using unified parameters (map to FLUX format)
    const fluxPayload: any = {
      input: {
        task_type: task,  // FLUX uses task_type vs Qwen uses task
        prompt,
        ...(task === 'edit' && { image_data: image }),  // FLUX uses image_data vs Qwen uses image
        num_inference_steps: steps,
        guidance_scale: guidanceScale,
        ...(task === 'generate' && { 
          height: 1024, 
          width: 1024 
        }),
        ...(seed && { seed }),
      }
    };

    console.log(`Calling FLUX API with task: ${task}, prompt: ${prompt.substring(0, 50)}...`);

    // Start FLUX RunPod job (same pattern as Qwen)
    const jobResponse = await fetch(`${FLUX_BASE_URL}/run`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RUNPOD_API_KEY.value().trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(fluxPayload),
    });

    if (!jobResponse.ok) {
      const errorText = await jobResponse.text();
      console.error(`FLUX API error (${jobResponse.status}):`, errorText);
      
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

    console.log(`FLUX job started: ${jobId}`);

    // Poll for job completion (reuse existing polling logic)
    const result = await pollFluxJob(jobId);

    // Log successful usage (same pattern as Qwen)
    await logRunPodUsage(userId, task, result.executionTime || 0);

    console.log(`FLUX job completed successfully for user: ${userId}`);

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
    console.error('FLUX processing error:', error);
    
    if (error instanceof HttpsError) {
      throw error;
    }
    
    console.error('Unexpected error in processImageWithFlux:', error);
    throw new HttpsError('internal', 'Image processing failed');
  }
}

/**
 * Get FLUX service health and user limits (same pattern as Qwen)
 */
export async function getFluxStatus(request: FirebaseRequest) {
  try {
    const { auth } = request;
    
    if (!auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    // Check FLUX health (map to FLUX format)
    const healthResponse = await fetch(`${FLUX_BASE_URL}/run`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RUNPOD_API_KEY.value().trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: { task_type: 'health' }  // FLUX uses task_type
      }),
    });

    const isHealthy = healthResponse.ok;
    
    // Get user usage
    const userId = auth.uid;
    const usage = await getUserCurrentUsage(userId);

    return {
      success: true,
      fluxStatus: isHealthy ? 'healthy' : 'unavailable',
      userUsage: usage,
      availableTasks: ['edit', 'generate'],  // Exclude health from user-facing tasks
      processingTime: '3-8 seconds typical',  // Same as Qwen pattern
      endpoint: FLUX_BASE_URL,
    };

  } catch (error) {
    console.error('FLUX status check error:', error);
    
    return {
      success: false,
      fluxStatus: 'error',
      error: 'Failed to check service status',
    };
  }
}

/**
 * Poll FLUX RunPod job until completion with exponential backoff (same pattern as Qwen)
 */
export async function pollFluxJob(jobId: string): Promise<RunPodJobResponse> {
  const startTime = Date.now();
  let attempt = 0;

  while (attempt < POLLING_CONFIG.maxAttempts) {
    try {
      const response = await fetch(`${FLUX_BASE_URL}/status/${jobId}`, {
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
        throw new HttpsError('internal', `FLUX job failed: ${jobData.error || 'Unknown error'}`);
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