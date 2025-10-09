# FLUX.1 Kontext-dev Firebase Functions Integration

## Overview
This integration adds FLUX.1 Kontext-dev capabilities to the Artyx Firebase Functions, enabling advanced text-based image editing through RunPod serverless infrastructure.

## New Functions

### `processImageWithFlux`
Advanced image processing using FLUX.1 Kontext-dev (12B parameter model).

**Parameters:**
```typescript
{
  model: 'edit' | 'generate' | 'health', // Actual FLUX task types
  prompt: string,
  images: string[], // base64 encoded (for edit tasks)
  steps?: number,         // default: 50 (FLUX default)
  guidanceScale?: number, // default: 2.5 (FLUX default)  
  strength?: number,      // default: 0.8
  seed?: number          // optional for reproducibility
}
```

**FLUX-Specific Features:**
- **Text-based editing**: Advanced prompt understanding for image modifications
- **Character consistency**: Preserve character appearance across edits
- **Style transfer**: Apply artistic styles while maintaining content
- **Quality enhancement**: Upscale and enhance image quality
- **12B parameter model**: Superior results compared to smaller models

**Example Usage:**
```javascript
// Image editing
const editResult = await processImageWithFlux({
  model: 'edit',
  prompt: 'Add vibrant sunset colors to the sky, enhance the lighting',
  images: [base64ImageData],
  steps: 50,
  guidanceScale: 2.5,
  strength: 0.8
});

// Image generation
const generateResult = await processImageWithFlux({
  model: 'generate',
  prompt: 'A beautiful landscape with mountains and sunset',
  steps: 50,
  guidanceScale: 2.5
});
```

### `getFluxStatus`
Check FLUX service health and user limits.

**Response:**
```typescript
{
  success: boolean,
  fluxStatus: 'healthy' | 'unavailable' | 'error',
  userUsage: {
    today: number,
    limit: number,
    resetTime: string
  },
  availableTasks: string[],
  capabilities: {
    model: 'FLUX.1-Kontext-dev',
    parameters: '12B',
    features: string[]
  },
  processingTime: string,
  endpoint: string
}
```

## Configuration

### Endpoints
- **FLUX Service**: `https://api.runpod.ai/v2/sf38w3d4v2ce9k`
- **Existing Qwen**: `https://api.runpod.ai/v2/jfv3n4ua4haq2y`

### Authentication
- **API Key**: Reuses existing `RUNPOD_API_KEY` Firebase secret
- **User Auth**: Firebase Authentication required for all requests

### Processing Characteristics
- **Model**: FLUX.1-Kontext-dev (12B parameters)
- **Processing Time**: 30-60 seconds typical (longer than Qwen due to model size)
- **Image Limit**: 15MB maximum (larger than standard 10MB for FLUX capabilities)
- **Polling**: 8-second intervals with 5-minute timeout

## FLUX Task Types (Actual Implementation)

### `edit`
Text-based image editing with prompt instructions.
- **Use case**: "Add sunset colors", "Change background to forest", "Remove objects"
- **Requires**: Base64 image data + prompt
- **API**: `task_type: "edit", image_data: base64, prompt: string`
- **Strength**: 0.6-0.8 recommended
- **Steps**: 50 (FLUX default)

### `generate`
Text-to-image generation without input image.
- **Use case**: "Create a landscape with mountains", "Generate a portrait"
- **Requires**: Only prompt (no input image needed)
- **API**: `task_type: "generate", prompt: string, height: 1024, width: 1024`
- **Output**: 1024x1024 generated image
- **Steps**: 50 (FLUX default)

### `health`
Service health check and status.
- **Use case**: Check if FLUX service is available
- **API**: `task_type: "health"`
- **Response**: Service status and availability

## Error Handling

### FLUX-Specific Errors
- **Invalid task**: Must be one of the supported FLUX task types
- **Image too large**: 15MB limit for FLUX processing
- **Processing timeout**: 5-minute timeout for 12B model
- **Service unavailable**: RunPod endpoint health check failures

### Rate Limiting
- **Shared quota**: FLUX requests count toward existing daily limits
- **Free tier**: 10 requests/day
- **Premium tier**: 100 requests/day
- **Usage tracking**: Logged as `flux_{task}` for analytics

## Deployment

### Prerequisites
1. **RunPod endpoint**: Ensure `sf38w3d4v2ce9k` is active and deployed
2. **FLUX server**: FLUX.1 Kontext-dev server must be running on RunPod
3. **API key**: Existing `RUNPOD_API_KEY` secret configured

### Deploy Commands
```bash
cd firebase-functions
npm run build
npm run deploy
```

### Verification
```bash
# Test FLUX integration
node test_flux_integration.js

# Check function logs
npm run logs
```

## Integration Examples

### iOS Swift Integration
```swift
let request = UnifiedAIImageRequest(
    model: "text_edit",
    prompt: "Add dramatic storm clouds to the sky",
    images: [imageBase64],
    steps: 25,
    guidanceScale: 4.0,
    strength: 0.8
)

let result = try await firebaseFunctions
    .httpsCallable("processImageWithFlux")
    .call(request)
```

### Web JavaScript Integration
```javascript
const fluxProcess = firebase.functions().httpsCallable('processImageWithFlux');

const result = await fluxProcess({
  model: 'character_consistency',
  prompt: 'Change outfit to medieval armor while preserving face',
  images: [base64Image],
  steps: 30,
  guidanceScale: 3.5
});
```

## Monitoring

### Key Metrics
- **Processing time**: Monitor 30-60 second range for FLUX
- **Success rate**: Track completion vs timeout/failure
- **Task distribution**: Monitor which FLUX tasks are most popular
- **Resource usage**: Watch for memory/timeout issues with 12B model

### Analytics Events
- **Type**: `flux_processing`
- **Task**: Specific FLUX task type
- **Model**: `FLUX.1-Kontext-dev`
- **Execution time**: Actual processing duration

## Comparison with Existing Services

| Service | Model | Processing Time | Capabilities | Use Cases |
|---------|-------|-----------------|--------------|-----------|
| **FLUX** | 12B params | 30-60s | Text-based editing, character consistency | Advanced image editing, style transfer |
| **Qwen** | Smaller | 45-50s | Background replacement, general editing | Background changes, object removal |
| **Nano Banana** | Various | 3-8s | Multi-image processing | Quick edits, batch processing |

## Best Practices

### Performance Optimization
- Use appropriate step counts (20-30 for FLUX)
- Optimize guidance scale (3.0-5.0 range)
- Choose correct task type for desired outcome
- Monitor timeout thresholds for 12B model

### Cost Management
- FLUX shares rate limits with existing services
- Longer processing times may impact user experience
- Consider offering FLUX as premium feature

### Quality Guidelines
- Provide detailed, specific prompts for best results
- Use character consistency for person-related edits
- Apply quality enhancement for upscaling needs
- Test different strength values for optimal balance

## Troubleshooting

### Common Issues
1. **Timeout errors**: FLUX processing takes longer, increase patience
2. **Task validation**: Ensure using valid FLUX task types
3. **Image size**: Check 15MB limit for FLUX processing
4. **Endpoint unavailable**: Verify RunPod FLUX server deployment

### Debug Mode
Enable detailed logging for FLUX-specific debugging:
```javascript
console.log('FLUX processing started:', { task, prompt, imageSize });
```

## Future Enhancements

### Planned Features
- **Batch processing**: Multiple images with FLUX
- **Custom model parameters**: Fine-tuned FLUX configurations
- **Real-time progress**: WebSocket updates for long processing
- **Quality presets**: Predefined settings for common use cases

### Integration Opportunities
- **iOS app**: Advanced editing modes using FLUX capabilities
- **Web dashboard**: Admin interface for FLUX monitoring
- **Analytics**: Detailed FLUX usage and performance metrics