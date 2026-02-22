import { InferenceClient } from "@huggingface/inference";
import dotenv from "dotenv";

dotenv.config();

const token = process.env.HF_TOKEN?.trim();
if (!token || !token.startsWith('hf_')) {
  throw new Error(`❌ Invalid HF_TOKEN! Got: ${JSON.stringify(token)}`);
}

// ✅ CORRECT: Pass token AS STRING (not object!)
const client = new InferenceClient(token); // ← THIS FIXES "startsWith is not a function"

const QWEN_MODEL = "Qwen/Qwen2.5-7B-Instruct";

export async function generateAnswer(prompt, options = {}) {
  try {
    console.log(`🧠 Generating answer (first 50 chars): "${prompt.substring(0, 50)}..."`);
    
    const { temperature = 0.4, maxTokens = 1024 } = options;

    const response = await client.chatCompletion({
      model: QWEN_MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature,
      max_tokens: maxTokens,
    });

    const answer = response.choices[0].message.content.trim();
    console.log(`✅ Answer generated (${answer.length} chars)`);
    return answer;
  } catch (err) {
    console.error('❌ Qwen API error:', {
      message: err.message,
      status: err.response?.status,
      tokenFirst5: token.substring(0, 5) + '...'
    });
    
    if (err.message.includes('ETIMEDOUT') || err.message.includes('fetch failed')) {
      console.error('\n💡 NETWORK ISSUE: HF API might be blocked in Ethiopia.');
      console.error('   Try: Mobile hotspot OR switch to local embeddings (see below)');
    }
    
    throw new Error(`LLM generation failed: ${err.message || 'unknown error'}`);
  }
}