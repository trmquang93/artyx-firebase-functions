# 🔥 Firebase Functions ↔ RunPod Integration (Refactored)

## Overview
These Firebase Functions provide a secure, authenticated proxy to your RunPod AI Image Editing Server with comprehensive error handling, rate limiting, and usage analytics. The codebase has been refactored from a single 679-line file into modular services for better maintainability.

## 🏗️ **Architecture** (Updated September 2025)
- **Modular Design**: Separated into focused service files
- **Updated Endpoint**: Now uses working RunPod endpoint `jfv3n4ua4haq2y`
- **TypeScript**: Full type safety with centralized interfaces
- **Service Separation**: fal.ai and RunPod logic completely separated

### File Structure
```
src/
├── index.ts                 # Main exports (reduced to ~100 lines)
├── config/
│   └── index.ts            # Configuration constants (NEW ENDPOINT)
├── types/
│   └── index.ts            # TypeScript interfaces
└── services/
    ├── falAiService.ts     # fal.ai API logic
    ├── runPodService.ts    # RunPod API logic (UPDATED ENDPOINT)
    └── usageService.ts     # Rate limiting & analytics
```

## 🚀 **New Functions Added:**

### 1. `processImageWithRunPod`
**Purpose**: Process images using RunPod AI with job polling and comprehensive error handling

**Benefits**:
- 🔐 **Security**: RunPod API key hidden from client apps
- 🚦 **Rate Limiting**: Integrates with existing credit system
- 📊 **Analytics**: Detailed usage tracking and monitoring
- ⚡ **Performance**: Optimized polling with timeout handling
- 🌍 **Global**: Firebase Functions auto-scale globally

### 2. `getRunPodStatus`
**Purpose**: Check RunPod service health and user usage limits

## 📋 **Setup & Deployment:**

### Step 1: Configure RunPod API Secret
```bash
cd artyx-ios/firebase-functions
firebase functions:secrets:set RUNPOD_API_KEY
# Enter when prompted: YOUR_RUNPOD_API_KEY
```

### Step 2: Build and Deploy
```bash
# Build TypeScript
npm run build

# Deploy all functions
firebase deploy --only functions

# Or deploy specific functions
firebase deploy --only functions:processImageWithRunPod,getRunPodStatus
```

### Step 3: Test Deployment
```bash
# Test locally with emulators
npm run serve

# Check logs
firebase functions:log
```

## 📱 **iOS Integration:**

### Swift Implementation
```swift
import FirebaseFunctions

class FirebaseImageService: AIImageProcessingService {
    private let functions = Functions.functions()
    
    func processImage(image: UIImage, prompt: String, task: String = "background_replacement") async throws -> UIImage {
        // Convert image to base64
        guard let imageData = image.jpegData(compressionQuality: 0.8),
              let base64Image = imageData.base64EncodedString() as String? else {
            throw AIProcessingError.invalidImage
        }
        
        // Prepare request data
        let data: [String: Any] = [
            "task": task,
            "prompt": prompt,
            "image": base64Image,
            "steps": 25,
            "guidanceScale": 7.5,
            "strength": 0.8
        ]
        
        do {
            // Call Firebase Function
            let result = try await functions.httpsCallable("processImageWithRunPod").call(data)
            
            // Parse response
            guard let resultData = result.data as? [String: Any],
                  let success = resultData["success"] as? Bool,
                  success,
                  let imageResult = resultData["result"] as? [String: Any],
                  let base64Result = imageResult["image"] as? String,
                  let processedImageData = Data(base64Encoded: base64Result),
                  let processedImage = UIImage(data: processedImageData) else {
                throw AIProcessingError.invalidResponse
            }
            
            return processedImage
            
        } catch {
            if let functionsError = error as? FunctionsError {
                switch functionsError.code {
                case .unauthenticated:
                    throw AIProcessingError.authenticationRequired
                case .resourceExhausted:
                    throw AIProcessingError.rateLimitExceeded
                case .deadlineExceeded:
                    throw AIProcessingError.processingTimeout
                default:
                    throw AIProcessingError.processingFailed(functionsError.localizedDescription)
                }
            }
            throw error
        }
    }
    
    func checkServiceStatus() async throws -> ServiceStatus {
        do {
            let result = try await functions.httpsCallable("getRunPodStatus").call()
            
            guard let resultData = result.data as? [String: Any],
                  let success = resultData["success"] as? Bool,
                  success,
                  let runpodStatus = resultData["runpodStatus"] as? String,
                  let userUsage = resultData["userUsage"] as? [String: Any] else {
                throw AIProcessingError.invalidResponse
            }
            
            return ServiceStatus(
                isHealthy: runpodStatus == "healthy",
                usage: userUsage,
                availableTasks: resultData["availableTasks"] as? [String] ?? []
            )
            
        } catch {
            throw AIProcessingError.serviceUnavailable
        }
    }
}

// Supporting types
enum AIProcessingError: Error, LocalizedError {
    case invalidImage
    case invalidResponse
    case authenticationRequired
    case rateLimitExceeded
    case processingTimeout
    case processingFailed(String)
    case serviceUnavailable
    
    var errorDescription: String? {
        switch self {
        case .invalidImage:
            return "Invalid image format"
        case .invalidResponse:
            return "Invalid server response"
        case .authenticationRequired:
            return "Please sign in to continue"
        case .rateLimitExceeded:
            return "Daily limit reached. Please try tomorrow."
        case .processingTimeout:
            return "Processing took too long. Please try again."
        case .processingFailed(let message):
            return "Processing failed: \(message)"
        case .serviceUnavailable:
            return "Service temporarily unavailable"
        }
    }
}

struct ServiceStatus {
    let isHealthy: Bool
    let usage: [String: Any]
    let availableTasks: [String]
}
```

### Usage in SwiftUI View
```swift
struct ImageEditingView: View {
    @StateObject private var imageService = FirebaseImageService()
    @State private var isProcessing = false
    @State private var processedImage: UIImage?
    @State private var errorMessage: String?
    
    var body: some View {
        VStack {
            // Image display
            if let processed = processedImage {
                Image(uiImage: processed)
                    .resizable()
                    .aspectRatio(contentMode: .fit)
            }
            
            // Processing button
            Button("Process Image") {
                processImage()
            }
            .disabled(isProcessing)
            
            // Loading indicator
            if isProcessing {
                ProgressView("Processing image...")
                    .padding()
            }
            
            // Error message
            if let error = errorMessage {
                Text(error)
                    .foregroundColor(.red)
                    .padding()
            }
        }
    }
    
    private func processImage() {
        guard let inputImage = UIImage(systemName: "photo") else { return }
        
        isProcessing = true
        errorMessage = nil
        
        Task {
            do {
                let result = try await imageService.processImage(
                    image: inputImage,
                    prompt: "Add beautiful sunset colors"
                )
                
                await MainActor.run {
                    processedImage = result
                    isProcessing = false
                }
                
            } catch {
                await MainActor.run {
                    errorMessage = error.localizedDescription
                    isProcessing = false
                }
            }
        }
    }
}
```

## 🌐 **Web/JavaScript Integration:**

### JavaScript/Web Usage
```javascript
import { getFunctions, httpsCallable } from 'firebase/functions';

class FirebaseImageService {
    constructor() {
        this.functions = getFunctions();
    }
    
    async processImage(imageFile, prompt, task = 'background_replacement') {
        try {
            // Convert image to base64
            const base64Image = await this.fileToBase64(imageFile);
            
            // Call Firebase Function
            const processImage = httpsCallable(this.functions, 'processImageWithRunPod');
            const result = await processImage({
                task: task,
                prompt: prompt,
                image: base64Image,
                steps: 25,
                guidanceScale: 7.5,
                strength: 0.8
            });
            
            if (result.data.success) {
                return {
                    success: true,
                    imageBase64: result.data.result.image,
                    metadata: result.data.metadata
                };
            } else {
                throw new Error('Processing failed');
            }
            
        } catch (error) {
            console.error('Image processing error:', error);
            throw error;
        }
    }
    
    async checkServiceStatus() {
        try {
            const getStatus = httpsCallable(this.functions, 'getRunPodStatus');
            const result = await getStatus();
            
            return result.data;
            
        } catch (error) {
            console.error('Status check error:', error);
            throw error;
        }
    }
    
    fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = () => {
                const base64 = reader.result.split(',')[1]; // Remove data URL prefix
                resolve(base64);
            };
            reader.onerror = error => reject(error);
        });
    }
}

// Usage example
const imageService = new FirebaseImageService();

document.getElementById('processButton').addEventListener('click', async () => {
    const fileInput = document.getElementById('imageInput');
    const promptInput = document.getElementById('promptInput');
    
    if (fileInput.files[0] && promptInput.value) {
        try {
            const result = await imageService.processImage(
                fileInput.files[0],
                promptInput.value
            );
            
            // Display result
            const img = document.getElementById('resultImage');
            img.src = `data:image/jpeg;base64,${result.imageBase64}`;
            
        } catch (error) {
            alert('Processing failed: ' + error.message);
        }
    }
});
```

## 📊 **Function Parameters:**

### `processImageWithRunPod`
```typescript
interface ProcessImageRequest {
  task: 'edit' | 'background_replacement' | 'generate' | 'health';
  prompt: string;                    // Required: Processing instruction
  image?: string;                    // Base64 encoded image
  imageUrl?: string;                 // Public image URL (alternative to image)
  steps?: number;                    // Optional: 10-100 (default: 25)
  guidanceScale?: number;            // Optional: 1.0-20.0 (default: 7.5)
  strength?: number;                 // Optional: 0.1-1.0 (default: 0.8)
  seed?: number;                     // Optional: For reproducible results
}

interface ProcessImageResponse {
  success: boolean;
  jobId: string;
  result: {
    image: string;                   // Base64 encoded result
    message: string;
    metadata: any;
  };
  metadata: {
    executionTime: number;           // Processing time in ms
    delayTime: number;               // Queue time in ms
    task: string;
    prompt: string;
  };
}
```

### `getRunPodStatus`
```typescript
interface StatusResponse {
  success: boolean;
  runpodStatus: 'healthy' | 'unavailable' | 'error';
  userUsage: {
    today: number;                   // Requests used today
    limit: number;                   // Daily limit
    resetTime: string;               // When limit resets
  };
  availableTasks: string[];          // Available processing tasks
  processingTime: string;            // Typical processing time
  endpoint: string;                  // RunPod endpoint URL
}
```

## 🔧 **Advanced Configuration:**

### Environment Variables
The functions use Firebase secrets for secure configuration:

- `RUNPOD_API_KEY`: Your RunPod API key (required)
- Reuses existing `FAL_AI_API_KEY` pattern from current implementation

### Rate Limiting Integration
The functions integrate with your existing rate limiting system:

```typescript
const RATE_LIMITS = {
  free: { requests: 10, period: 24 * 60 * 60 * 1000 },
  premium: { requests: 100, period: 24 * 60 * 60 * 1000 },
};
```

### Polling Configuration
```typescript
const POLLING_CONFIG = {
  maxAttempts: 24,        // 2 minutes max wait
  intervalMs: 5000,       // 5 second intervals
  timeoutMs: 120000,      // 2 minute total timeout
};
```

## 📈 **Analytics & Monitoring:**

### Firestore Collections Created
1. **`usage`**: Daily usage tracking per user
2. **`runpod_analytics`**: Detailed processing analytics
3. **`analytics`**: General analytics (existing)

### Sample Analytics Query
```javascript
// Get user's RunPod usage for the month
const analytics = await admin.firestore()
  .collection('runpod_analytics')
  .where('userId', '==', userId)
  .where('timestamp', '>=', startOfMonth)
  .orderBy('timestamp', 'desc')
  .get();

const usage = analytics.docs.map(doc => ({
  task: doc.data().task,
  executionTime: doc.data().executionTime,
  timestamp: doc.data().timestamp,
}));
```

## 🚨 **Error Handling:**

### Error Codes & Messages
- `unauthenticated`: User must be authenticated
- `invalid-argument`: Missing or invalid parameters
- `resource-exhausted`: Rate limit exceeded
- `deadline-exceeded`: Processing timeout
- `internal`: Server/service error

### Retry Strategy
The functions implement intelligent retry with exponential backoff:
- Network errors: 3 retries with 2-second delays
- Job polling: 24 attempts over 2 minutes
- Timeout protection: Hard 5-minute function timeout

## 🧪 **Testing:**

### Local Testing with Emulators
```bash
cd firebase-functions
npm run serve

# Test in browser: http://localhost:4000
# Functions UI: http://localhost:5001/artyx-project/us-central1/processImageWithRunPod
```

### Unit Testing
```bash
# Install test dependencies
npm install --save-dev @firebase/rules-unit-testing

# Run tests
npm test
```

## 🚀 **Production Deployment:**

### Deploy Commands
```bash
# Deploy all functions
firebase deploy --only functions

# Deploy specific function
firebase deploy --only functions:processImageWithRunPod

# Check deployment status
firebase functions:log
```

### Performance Monitoring
- **Function execution time**: Monitor in Firebase Console
- **Error rates**: Set up alerts for failed invocations
- **Usage patterns**: Track via Firestore analytics collections

## 🔐 **Security Features:**

1. **API Key Protection**: RunPod key never exposed to clients
2. **User Authentication**: Firebase Auth integration required
3. **Rate Limiting**: Prevent API abuse with usage tracking
4. **Input Validation**: Comprehensive parameter validation
5. **Error Sanitization**: Don't leak internal errors to clients

## 💰 **Cost Optimization:**

1. **Efficient Polling**: Optimized job status checking
2. **Timeout Protection**: Prevent runaway functions
3. **Usage Tracking**: Monitor expensive AI API calls
4. **Regional Deployment**: US-Central1 for optimal performance
5. **Memory Optimization**: 1GB memory allocation for image processing

---

## 🎯 **Benefits Summary:**

✅ **Secure**: API keys hidden from client applications  
✅ **Scalable**: Firebase Functions auto-scale globally  
✅ **Monitored**: Comprehensive logging and analytics  
✅ **Rate Limited**: Integrated with existing credit system  
✅ **Error Resilient**: Robust error handling and retries  
✅ **Cost Effective**: Optimized polling and timeout handling  
✅ **Multi-platform**: Works with iOS, Android, Web, and more  

Your RunPod AI Image Editing Server is now accessible through secure, scalable Firebase Functions! 🔥✨