// RunPod API response interfaces
export interface RunPodJobResponse {
  id: string;
  status: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  output?: {
    image: string;
    message: string;
    metadata: any;
  };
  error?: string;
  executionTime?: number;
  delayTime?: number;
}

// Unified AI Image Request interface - supports both fal.ai and RunPod
export interface UnifiedAIImageRequest {
  model: string;           // Model name for fal.ai OR task type for RunPod
  prompt: string;          // AI generation prompt
  images: string[];        // Array of base64 encoded images
  contentTypes?: string[]; // Content types (mainly for fal.ai compatibility)
  steps?: number;          // Number of inference steps (default: 25)
  guidanceScale?: number;  // Guidance scale for generation (default: 7.5)
  strength?: number;       // Strength parameter (default: 0.8)
  seed?: number;           // Seed for reproducibility
}

// fal.ai API interfaces (legacy - still supported for backward compatibility)
export interface FalAiImageRequest {
  model: string;
  prompt: string;
  imageData: string | string[];
  contentType: string | string[];
}

export interface FalAiResponse {
  images?: any[];
  image?: any;
  seed?: number;
  inference_time?: number;
  requestId?: string;
}

// RunPod API interfaces (legacy - still supported for backward compatibility)
export interface RunPodImageRequest {
  task: string;
  prompt: string;
  image?: string;
  imageUrl?: string;
  steps?: number;
  guidanceScale?: number;
  strength?: number;
  seed?: number;
}

// FLUX.1 Kontext-dev specific interface (based on actual FLUX API)
export interface FluxImageRequest extends UnifiedAIImageRequest {
  model: 'edit' | 'generate' | 'health';  // Actual FLUX task types
  height?: number;                         // For generate tasks (default: 1024)
  width?: number;                          // For generate tasks (default: 1024)
  imageData?: string;                      // For edit tasks (base64)
}

// Usage tracking interfaces
export interface UsageData {
  count: number;
  lastUsed: Date;
  models?: string[];
  runpodTasks?: string[];
}

export interface UserUsage {
  today: number;
  limit: number;
  resetTime: string;
}

// Common Firebase Functions interfaces
export interface FirebaseRequest<T = any> {
  data: T;
  auth?: {
    uid: string;
  };
}

export interface FirebaseResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

// Analytics interfaces
export interface AnalyticsEvent {
  userId: string;
  timestamp: Date;
  type: 'image_generation' | 'runpod_processing' | 'flux_processing';
}

export interface ImageGenerationEvent extends AnalyticsEvent {
  model: string;
  type: 'image_generation';
}

export interface RunPodProcessingEvent extends AnalyticsEvent {
  task: string;
  executionTime: number;
  type: 'runpod_processing';
}

export interface FluxProcessingEvent extends AnalyticsEvent {
  task: string;
  executionTime: number;
  model: 'FLUX.1-Kontext-dev';
  type: 'flux_processing';
}