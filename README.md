# Artyx Firebase Functions

Secure API proxy for the Artyx iOS app, providing rate-limited access to fal.ai image generation services while keeping API keys secure on the server.

## Security Features

- **API Key Protection**: fal.ai API key stored securely on Firebase Functions, never exposed to client
- **Authentication Required**: All functions require Firebase Authentication (anonymous auth supported)
- **Rate Limiting**: Per-user daily limits to prevent abuse
- **Request Validation**: Input validation and sanitization
- **Usage Logging**: Comprehensive logging for monitoring and analytics

## Functions

### `generateImage`
Generates images using fal.ai API with the provided model, prompt, and reference image.

**Parameters:**
- `model` (string): fal.ai model endpoint (e.g., "fal-ai/nano-banana/edit")
- `prompt` (string): Text prompt for image generation
- `image_url` (string): URL of reference image

**Returns:**
- `success` (boolean): Whether the operation succeeded
- `data` (object): fal.ai API response containing generated image URLs

### `uploadImage`
Uploads an image to fal.ai storage and returns a secure URL.

**Parameters:**
- `imageData` (string): Base64-encoded image data
- `contentType` (string): MIME type of the image

**Returns:**
- `success` (boolean): Whether the upload succeeded
- `imageURL` (string): Secure URL for the uploaded image

### `getUserUsage`
Gets current usage statistics for the authenticated user.

**Returns:**
- `success` (boolean): Whether the operation succeeded
- `usage` (object): Usage statistics including count, limit, and reset time

### `ping`
Health check endpoint for monitoring service availability.

**Returns:**
- `success` (boolean): Always true if service is running
- `timestamp` (string): Current server timestamp
- `version` (string): Function version
- `authenticated` (boolean): Whether the request was authenticated

## Setup Instructions

### 1. Install Dependencies
```bash
cd firebase-functions
npm install
```

### 2. Configure Environment Variables
Set your fal.ai API key in Firebase Functions configuration:
```bash
firebase functions:config:set falai.apikey="your-fal-ai-api-key-here"
```

### 3. Deploy Functions
```bash
npm run deploy
```

### 4. Local Development
To run functions locally with the Firebase emulator:
```bash
npm run serve
```

## Rate Limiting

Current rate limits:
- **Free tier**: 10 requests per day
- **Premium tier**: 100 requests per day

Rate limits are enforced per Firebase user (UID) and reset daily.

## Error Handling

Functions return standardized error responses:
- `unauthenticated`: User must be authenticated
- `invalid-argument`: Missing or invalid parameters
- `resource-exhausted`: Rate limit exceeded
- `internal`: Server-side error (API key issues, fal.ai errors)

## Monitoring

Usage data is logged to Firestore collections:
- `usage`: Daily usage counts per user
- `analytics`: Detailed generation logs for monitoring

## Security Considerations

1. **API Key Security**: fal.ai API key is never exposed to clients
2. **Authentication**: All functions require valid Firebase authentication
3. **Rate Limiting**: Prevents abuse and controls costs
4. **Input Validation**: All inputs are validated before processing
5. **Error Masking**: Internal errors are not exposed to clients

## Cost Management

Functions are configured with appropriate timeouts and memory limits:
- `generateImage`: 5-minute timeout, 1GB memory (for large image processing)
- Other functions: Default timeout and memory

Monitor usage through Firebase Console and adjust rate limits as needed.

## Troubleshooting

### Common Issues

1. **"Service configuration error"**
   - Check that fal.ai API key is properly configured
   - Verify the key has sufficient credits

2. **"Resource exhausted"**
   - User has exceeded daily rate limit
   - Check usage with `getUserUsage` function

3. **"Service temporarily unavailable"**
   - fal.ai service is down or overloaded
   - Retry after a delay

### Debugging

View function logs:
```bash
npm run logs
```

Test functions locally:
```bash
npm run serve
```

Check function configuration:
```bash
firebase functions:config:get
```