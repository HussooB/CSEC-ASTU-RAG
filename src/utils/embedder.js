import { InferenceClient } from "@huggingface/inference";
import dotenv from "dotenv";

dotenv.config();

const token = process.env.HF_TOKEN?.trim();
console.log('🔐 HF_TOKEN loaded:', token ? `✓ YES (starts with: ${token.substring(0, 5)}...)` : '✗ NO');

if (!token || !token.startsWith('hf_')) {
  throw new Error(
    `❌ Invalid HF_TOKEN! Must be format: hf_xxx\n` +
    `   Got: ${JSON.stringify(token)}\n` +
    `   Fix: Edit .env → HF_TOKEN=hf_your_token (NO quotes/spaces)`
  );
}

// ✅ FIX: Pass token AS STRING (not object!)
const client = new InferenceClient(token); // ← THIS IS THE FIX

export async function embedText(text) {
  if (!text?.trim()) throw new Error("Text required for embedding");

  try {
    console.log(`🔤 Embedding "${text.substring(0, 30)}..."`);
    const result = await client.featureExtraction({
      model: "sentence-transformers/all-MiniLM-L6-v2",
      inputs: text,
    });

    const embedding = Array.isArray(result[0]) ? result[0] : result;
    console.log(`✅ Embedding success (${embedding.length} dims)`);
    return embedding;
  } catch (err) {
    console.error('❌ HF API Error details:', {
      message: err.message,
      name: err.name,
      cause: err.cause?.message || 'none',
      stack: err.stack?.split('\n').slice(0, 3).join('\n')
    });
    
    if (err.message.includes('ETIMEDOUT') || err.message.includes('fetch failed')) {
      console.error('\n💡 NETWORK ISSUE: HF API might be blocked in your region (common in Ethiopia).');
      console.error('   Try: Mobile hotspot / different network / or use local embeddings (see below)');
    }
    
    throw new Error(`Embedding failed: ${err.message}`);
  }
}