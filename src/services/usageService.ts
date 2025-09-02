import { HttpsError } from 'firebase-functions/v2/https';
import * as admin from 'firebase-admin';
import { RATE_LIMITS } from '../config';
import { UserUsage, UsageData } from '../types';

/**
 * Check if user has exceeded their daily rate limit
 */
export async function checkRateLimit(userId: string): Promise<void> {
  const today = new Date().toISOString().split('T')[0];
  const usageRef = admin.firestore().collection('usage').doc(`${userId}_${today}`);
  
  const doc = await usageRef.get();
  const currentUsage = doc.exists ? (doc.data()?.count || 0) : 0;
  
  // TODO: Determine user tier (free vs premium)
  const limit = RATE_LIMITS.free.requests;
  
  if (currentUsage >= limit) {
    throw new HttpsError(
      'resource-exhausted', 
      `Daily limit of ${limit} requests exceeded`
    );
  }
}

/**
 * Log usage for fal.ai image generation
 */
export async function logUsage(userId: string, model: string): Promise<void> {
  const today = new Date().toISOString().split('T')[0];
  const usageRef = admin.firestore().collection('usage').doc(`${userId}_${today}`);
  
  await admin.firestore().runTransaction(async (transaction) => {
    const doc = await transaction.get(usageRef);
    const currentCount = doc.exists ? (doc.data()?.count || 0) : 0;
    
    transaction.set(usageRef, {
      count: currentCount + 1,
      lastUsed: new Date(),
      models: admin.firestore.FieldValue.arrayUnion(model),
    }, { merge: true });
  });

  // Also log to analytics collection for monitoring
  await admin.firestore().collection('analytics').add({
    userId,
    model,
    timestamp: new Date(),
    type: 'image_generation',
  });
}

/**
 * Log RunPod usage for analytics and billing
 */
export async function logRunPodUsage(userId: string, task: string, executionTime: number): Promise<void> {
  const today = new Date().toISOString().split('T')[0];
  const usageRef = admin.firestore().collection('usage').doc(`${userId}_${today}`);
  
  // Update daily usage count
  await admin.firestore().runTransaction(async (transaction) => {
    const doc = await transaction.get(usageRef);
    const currentCount = doc.exists ? (doc.data()?.count || 0) : 0;
    
    transaction.set(usageRef, {
      count: currentCount + 1,
      lastUsed: new Date(),
      runpodTasks: admin.firestore.FieldValue.arrayUnion(task),
    }, { merge: true });
  });

  // Log detailed analytics
  await admin.firestore().collection('runpod_analytics').add({
    userId,
    task,
    executionTime,
    timestamp: new Date(),
    type: 'runpod_processing',
  });
}

/**
 * Get current user usage statistics
 */
export async function getUserCurrentUsage(userId: string): Promise<UserUsage> {
  const today = new Date().toISOString().split('T')[0];
  const usageDoc = await admin.firestore()
    .collection('usage')
    .doc(`${userId}_${today}`)
    .get();

  const usage = usageDoc.exists ? usageDoc.data() : { count: 0 };

  return {
    today: usage?.count || 0,
    limit: RATE_LIMITS.free.requests,
    resetTime: new Date(Date.now() + RATE_LIMITS.free.period).toISOString(),
  };
}