import { HttpsError } from 'firebase-functions/v2/https';
import { fal } from '@fal-ai/client';
import fetch from 'node-fetch';
import { FAL_AI_API_KEY, FAL_AI_BASE_URL } from '../config';
import { UnifiedAIImageRequest, FalAiResponse, FirebaseRequest } from '../types';
import { checkRateLimit, logUsage } from './usageService';

/**
 * Generate image using fal.ai API with unified parameters
 */
export async function generateImage(request: FirebaseRequest<UnifiedAIImageRequest>) {
  try {
    const { data, auth } = request;
    
    // Validate authentication
    if (!auth) {
      throw new HttpsError('unauthenticated', 'User must be authenticated');
    }

    // Validate input
    if (!data.model || !data.prompt || !data.images || data.images.length === 0) {
      throw new HttpsError('invalid-argument', 'Missing required parameters: model, prompt, images');
    }

    // Detect nano-banana model for special handling
    const isNanoBanana = data.model.includes('nano-banana');

    const userId = auth.uid;
    console.log(`Generate image request from user: ${userId}, model: ${data.model}`);

    // Check rate limiting
    await checkRateLimit(userId);

    // Validate API key
    if (!FAL_AI_API_KEY.value()) {
      console.error('fal.ai API key not configured');
      throw new HttpsError('internal', 'Service configuration error');
    }

    // Configure fal client
    fal.config({ credentials: FAL_AI_API_KEY.value() });

    // Process unified images array
    const imageDataArray = data.images;
    const contentTypeArray = data.contentTypes || Array(data.images.length).fill('image/jpeg');
    
    // Validate and convert images to data URLs
    const base64DataUrls: string[] = [];
    let totalSize = 0;
    
    for (let i = 0; i < imageDataArray.length; i++) {
      const imageData = imageDataArray[i];
      const contentType = contentTypeArray[i] || contentTypeArray[0]; // Use first contentType as fallback
      
      const imageBuffer = Buffer.from(imageData, 'base64');
      totalSize += imageBuffer.length;
      
      // Validate individual image size (max 5MB per image)
      if (imageBuffer.length > 5 * 1024 * 1024) {
        throw new HttpsError('invalid-argument', `Image ${i + 1} too large (max 5MB per image)`);
      }
      
      const base64DataUrl = `data:${contentType};base64,${imageData}`;
      base64DataUrls.push(base64DataUrl);
    }
    
    // Validate total size (max 10MB combined)
    if (totalSize > 10 * 1024 * 1024) {
      throw new HttpsError('invalid-argument', 'Total images too large (max 10MB combined)');
    }
    
    console.log(`Processing ${imageDataArray.length} image(s) for user: ${userId} (${totalSize} bytes total)`);

    // Prepare request payload for fal.ai - model-specific format
    const payload = isNanoBanana ? {
      prompt: data.prompt,
      image_urls: base64DataUrls, // nanobanana uses array format
      output_format: 'jpeg',
      num_images: 1,
    } : {
      prompt: data.prompt,
      image_urls: base64DataUrls, // other models now use array format too
      output_format: 'jpeg',
      num_images: 1,
    };

    console.log(`Calling fal.ai API with model: ${data.model}`);

    let normalizedResult;

    if (isNanoBanana) {
      // Use fal SDK for Nano Banana model
      try {
        console.log('Using fal SDK for Nano Banana model');
        
        // Convert base64 to Blobs and upload to fal storage
        const imageUrls: string[] = [];
        for (let i = 0; i < imageDataArray.length; i++) {
          const imageData = imageDataArray[i];
          const contentType = contentTypeArray[i] || contentTypeArray[0];
          
          // Convert base64 to Buffer, then to Blob
          const imageBuffer = Buffer.from(imageData, 'base64');
          const imageBlob = new Blob([imageBuffer], { type: contentType });
          
          console.log(`Uploading image ${i + 1} to fal storage...`);
          const url = await fal.storage.upload(imageBlob);
          imageUrls.push(url);
          console.log(`Image ${i + 1} uploaded: ${url}`);
        }

        console.log(`Calling fal.subscribe with ${imageUrls.length} images`);
        
        // Call Nano Banana with uploaded URLs
        const falResult = await fal.subscribe("fal-ai/nano-banana/edit", {
          input: {
            prompt: data.prompt,
            image_urls: imageUrls,
          },
          logs: true,
        });

        console.log(`fal SDK response:`, JSON.stringify(falResult.data, null, 2));

        // Normalize fal SDK response - use the structure directly since it already has the correct format
        normalizedResult = {
          ...falResult.data, // Spread the existing {images: [...], description: "..."}
          requestId: falResult.requestId,
        };

      } catch (falError: any) {
        console.error('fal SDK error:', falError);
        
        // Map fal SDK errors to Firebase errors
        if (falError.message?.includes('rate limit') || falError.status === 429) {
          throw new HttpsError('resource-exhausted', 'Service rate limit exceeded');
        } else if (falError.status === 401) {
          throw new HttpsError('internal', 'Service authentication error');
        } else if (falError.status >= 500) {
          throw new HttpsError('internal', 'Service temporarily unavailable');
        } else {
          throw new HttpsError('invalid-argument', `Image processing failed: ${falError.message || 'Unknown error'}`);
        }
      }

    } else {
      // Use existing fetch approach for other models
      const response = await fetch(`${FAL_AI_BASE_URL}/${data.model}`, {
        method: 'POST',
        headers: {
          'Authorization': `Key ${FAL_AI_API_KEY.value().trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`fal.ai API error (${response.status}):`, errorText);
        
        // Map fal.ai errors to user-friendly messages
        if (response.status === 401) {
          throw new HttpsError('internal', 'Service authentication error');
        } else if (response.status === 429) {
          throw new HttpsError('resource-exhausted', 'Service rate limit exceeded');
        } else if (response.status >= 500) {
          throw new HttpsError('internal', 'Service temporarily unavailable');
        } else {
          throw new HttpsError('invalid-argument', 'Invalid request parameters');
        }
      }

      const result = await response.json() as any;
      console.log(`Raw fal.ai response:`, JSON.stringify(result, null, 2));

      // Normalize response format to handle both 'image' and 'images' formats
      if (result.image) {
        // Single image format: {image: {...}}
        normalizedResult = {
          images: [result.image],
          seed: result.seed,
          inference_time: result.inference_time || result.timings?.inference
        };
      } else if (result.images) {
        // Multiple images format: {images: [{...}]}
        normalizedResult = result;
      } else {
        console.error('Unexpected fal.ai response format:', result);
        throw new HttpsError('internal', 'Unexpected API response format');
      }
    }

    // Log usage for monitoring and billing
    await logUsage(userId, data.model);

    console.log(`Image generation successful for user: ${userId}`);

    return {
      success: true,
      data: normalizedResult,
    };

  } catch (error) {
    console.error('Generate image error:', error);
    
    if (error instanceof HttpsError) {
      throw error;
    }
    
    // Log unexpected errors
    console.error('Unexpected error in generateImage:', error);
    throw new HttpsError('internal', 'Image generation failed');
  }
}