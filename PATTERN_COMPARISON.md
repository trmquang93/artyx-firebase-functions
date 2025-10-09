# FLUX vs Qwen Integration Pattern Comparison

## Unified Firebase Functions Interface

Both FLUX and Qwen services use the same Firebase Functions interface for consistency:

```typescript
interface UnifiedAIImageRequest {
  model: string;           // Task type: 'edit', 'generate', etc.
  prompt: string;          // AI processing prompt
  images: string[];        // Base64 encoded images
  steps?: number;          // Inference steps
  guidanceScale?: number;  // Guidance scale
  strength?: number;       // Strength parameter
  seed?: number;           // Seed for reproducibility
}
```

## Implementation Patterns

### 1. Request Processing Pattern
**Both services follow identical patterns:**

```typescript
// Same for both FLUX and Qwen
const { model: task, prompt, images, steps = 50, guidanceScale = 2.5, strength = 0.8, seed } = data;

// Validation
const validTasks = ['edit', 'generate', 'health']; // FLUX
const validTasks = ['edit', 'background_replacement', 'generate', 'health']; // Qwen

// Image processing
const image = images[0];
const imageBuffer = Buffer.from(image, 'base64');
if (imageBuffer.length > 10 * 1024 * 1024) {
  throw new HttpsError('invalid-argument', 'Image too large (max 10MB)');
}
```

### 2. Payload Mapping Pattern
**Different backend APIs, same Firebase interface:**

#### FLUX Payload (maps Firebase → FLUX API)
```typescript
const fluxPayload = {
  input: {
    task_type: task,                    // Maps to FLUX's task_type
    prompt,
    ...(task === 'edit' && { image_data: image }), // Maps to FLUX's image_data
    num_inference_steps: steps,
    guidance_scale: guidanceScale,
    ...(task === 'generate' && { height: 1024, width: 1024 }),
    ...(seed && { seed }),
  }
};
```

#### Qwen Payload (maps Firebase → Qwen API)
```typescript
const runPodPayload = {
  input: {
    task,                               // Direct mapping to Qwen's task
    prompt,
    image,                              // Direct mapping to Qwen's image
    num_inference_steps: steps,
    guidance_scale: guidanceScale,
    strength,
    ...(seed && { seed }),
  }
};
```

### 3. API Call Pattern
**Identical HTTP request structure:**

```typescript
// Both FLUX and Qwen use same pattern
const jobResponse = await fetch(`${SERVICE_BASE_URL}/run`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${RUNPOD_API_KEY.value().trim()}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(payload),
});
```

### 4. Response Pattern
**Identical response structure:**

```typescript
// Both services return same format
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
```

### 5. Error Handling Pattern
**Identical error handling:**

```typescript
// Same error codes and messages for both
if (jobResponse.status === 401) {
  throw new HttpsError('internal', 'Service authentication error');
} else if (jobResponse.status === 429) {
  throw new HttpsError('resource-exhausted', 'Service rate limit exceeded');
} else if (jobResponse.status >= 500) {
  throw new HttpsError('internal', 'Service temporarily unavailable');
} else {
  throw new HttpsError('invalid-argument', 'Invalid request parameters');
}
```

### 6. Status Check Pattern
**Identical health check pattern:**

```typescript
// FLUX maps to FLUX API format
const healthResponse = await fetch(`${FLUX_BASE_URL}/run`, {
  // ...
  body: JSON.stringify({ input: { task_type: 'health' } }),
});

// Qwen uses direct format
const healthResponse = await fetch(`${RUNPOD_BASE_URL}/run`, {
  // ...
  body: JSON.stringify({ input: { task: 'health' } }),
});

// Same response format for both
return {
  success: true,
  [service]Status: isHealthy ? 'healthy' : 'unavailable',
  userUsage: usage,
  availableTasks: [...],
  processingTime: '3-8 seconds typical',
  endpoint: SERVICE_BASE_URL,
};
```

## Key Benefits of Pattern Alignment

### 1. **Consistent iOS Integration**
```swift
// Same code works for both FLUX and Qwen
let request = UnifiedAIImageRequest(
    model: "edit",  // Works for both services
    prompt: "Add sunset colors",
    images: [imageBase64],
    steps: 50,
    guidanceScale: 2.5
)

// Just change function name
let fluxResult = try await firebaseFunctions.httpsCallable("processImageWithFlux").call(request)
let qwenResult = try await firebaseFunctions.httpsCallable("processImageWithRunPod").call(request)
```

### 2. **Shared Infrastructure**
- **Authentication**: Same Firebase Auth + RunPod API key
- **Rate Limiting**: Shared usage tracking and daily limits
- **Error Handling**: Consistent error messages and recovery
- **Polling**: Same job polling logic and timeouts
- **Analytics**: Same usage logging and metrics

### 3. **Simplified Maintenance**
- **Code Reuse**: Shared validation, error handling, logging patterns
- **Testing**: Same test patterns and validation logic
- **Documentation**: Consistent API documentation and examples
- **Debugging**: Same logging format and error tracking

## API Differences Handled by Mapping Layer

| Aspect | Qwen API | FLUX API | Firebase Interface |
|--------|----------|----------|-------------------|
| Task Field | `task` | `task_type` | `model` |
| Image Field | `image` | `image_data` | `images[0]` |
| Generation | Not supported | `height`, `width` | Automatic mapping |
| Health Check | `task: 'health'` | `task_type: 'health'` | `model: 'health'` |

## Usage Examples

### Edit Task (Same Interface, Different Backends)
```javascript
// FLUX edit request
const fluxEdit = await processImageWithFlux({
  model: 'edit',  // Maps to task_type: 'edit', image_data: base64
  prompt: 'Add dramatic lighting',
  images: [base64Image],
  steps: 50,
  guidanceScale: 2.5
});

// Qwen edit request  
const qwenEdit = await processImageWithRunPod({
  model: 'edit',  // Maps to task: 'edit', image: base64
  prompt: 'Add dramatic lighting', 
  images: [base64Image],
  steps: 25,
  guidanceScale: 7.5
});
```

### Generation Task (FLUX-Specific)
```javascript
const fluxGenerate = await processImageWithFlux({
  model: 'generate',  // Maps to task_type: 'generate', height: 1024, width: 1024
  prompt: 'A beautiful landscape',
  steps: 50,
  guidanceScale: 2.5
  // No images needed for generation
});
```

This pattern alignment ensures **seamless iOS integration**, **consistent user experience**, and **maintainable codebase** while accommodating the specific API requirements of each AI service backend.