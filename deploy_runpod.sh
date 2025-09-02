#!/bin/bash

echo "🔥 Firebase Functions - RunPod Integration Deployment"
echo "=================================================="

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: Please run this script from the firebase-functions directory"
    exit 1
fi

echo "📋 Pre-deployment checks..."

# Check if Firebase CLI is installed
if ! command -v firebase &> /dev/null; then
    echo "❌ Firebase CLI not found. Please install it:"
    echo "   npm install -g firebase-tools"
    exit 1
fi

# Check if user is logged in
if ! firebase projects:list &> /dev/null; then
    echo "🔐 Please login to Firebase:"
    firebase login
fi

echo "✅ Firebase CLI ready"

# Check if RunPod API key secret is configured
echo "🔑 Checking RunPod API key configuration..."
if firebase functions:secrets:access RUNPOD_API_KEY &> /dev/null; then
    echo "✅ RunPod API key is configured"
else
    echo "⚠️  RunPod API key not found. Configuring now..."
    echo "📝 Please enter your RunPod API key when prompted:"
    firebase functions:secrets:set RUNPOD_API_KEY
    
    if [ $? -ne 0 ]; then
        echo "❌ Failed to set RunPod API key"
        exit 1
    fi
    echo "✅ RunPod API key configured successfully"
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies"
    exit 1
fi

# Build TypeScript
echo "🔨 Building TypeScript..."
npm run build

if [ $? -ne 0 ]; then
    echo "❌ TypeScript build failed"
    exit 1
fi

echo "✅ Build successful"

# Ask for deployment confirmation
echo ""
echo "🚀 Ready to deploy RunPod Firebase Functions:"
echo "   - processImageWithRunPod"
echo "   - getRunPodStatus"
echo ""
read -p "Deploy to production? (y/N): " -n 1 -r
echo

if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "🚀 Deploying to Firebase..."
    
    # Deploy only the new RunPod functions
    firebase deploy --only functions:processImageWithRunPod,getRunPodStatus
    
    if [ $? -eq 0 ]; then
        echo ""
        echo "🎉 Deployment successful!"
        echo ""
        echo "📱 Your new Firebase Functions are ready:"
        echo "   ✅ processImageWithRunPod - Process images via RunPod API"
        echo "   ✅ getRunPodStatus - Check service health and usage"
        echo ""
        echo "📖 Integration examples available in RUNPOD_FUNCTIONS.md"
        echo "🔍 Monitor deployment: https://console.firebase.google.com"
        
        # Show recent logs
        echo ""
        echo "📋 Recent function logs:"
        firebase functions:log --limit 5
        
    else
        echo "❌ Deployment failed"
        exit 1
    fi
else
    echo "⏹️  Deployment cancelled"
    echo ""
    echo "💡 To test locally, run:"
    echo "   npm run serve"
    echo ""
    echo "💡 To deploy later, run:"
    echo "   firebase deploy --only functions:processImageWithRunPod,getRunPodStatus"
fi

echo ""
echo "📚 Next steps:"
echo "1. Test the functions using the iOS examples in RUNPOD_FUNCTIONS.md"
echo "2. Update your iOS app to use FirebaseImageService instead of direct RunPod calls"
echo "3. Monitor usage in Firebase Console -> Functions"
echo ""
echo "🔧 Function URLs:"
firebase functions:list | grep -E "(processImageWithRunPod|getRunPodStatus)" || echo "   Run 'firebase functions:list' to see deployed function URLs"