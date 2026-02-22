import { embedText } from "../utils/embedder.js";
import { chunkText } from "../utils/chunker.js";
import { qdrant } from "../config/qdrantClient.js";
import { v4 as uuidv4 } from "uuid";
import { generateAnswer } from "../utils/llm.js";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import multer from "multer";

const upload = multer({ storage: multer.memoryStorage() });

function buildQdrantFilter(filters = {}) {
  const must = Object.entries(filters).map(([key, value]) => ({
    key,
    match: { value },
  }));
  return must.length > 0 ? { must } : undefined;
}

export const ingestText = async (req, res) => {
  try {
    const { text, filename = "user_text.txt", ...extraPayload } = req.body;
    if (!text?.trim()) return res.status(400).json({ error: "Text required" });

    const chunks = chunkText(text).filter(Boolean);
    const points = [];

    for (const [i, chunk] of chunks.entries()) {
      const embedding = await embedText(chunk);
      if (!Array.isArray(embedding) || embedding.length === 0) continue;

      points.push({
        id: uuidv4(),
        vector: embedding,
        payload: { chunk, filename, chunkIndex: i, ...extraPayload },
      });
    }

    if (points.length > 0) await qdrant.upsert("docs", { points });
    res.json({ message: `${points.length} chunks stored`, chunks: points.length });
  } catch (e) {
    console.error("Ingestion error:", e);
    res.status(500).json({ error: e.message });
  }
};

export const ingestPDF = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "PDF file required" });

    const pdfData = new Uint8Array(req.file.buffer);
    const pdfDoc = await pdfjsLib.getDocument({ data: pdfData }).promise;

    let text = "";
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map((item) => item.str).join(" ") + "\n";
    }

    const filename = req.body.filename || req.file.originalname;
    const chunks = chunkText(text).filter(Boolean);
    const points = [];

    for (const [i, chunk] of chunks.entries()) {
      const embedding = await embedText(chunk);
      if (!Array.isArray(embedding) || embedding.length === 0) continue;

      points.push({
        id: uuidv4(),
        vector: embedding,
        payload: { chunk, filename, chunkIndex: i },
      });
    }

    if (points.length > 0) await qdrant.upsert("docs", { points });
    res.json({ message: `${points.length} chunks stored`, chunks: points.length });
  } catch (e) {
    console.error("PDF ingestion error:", e);
    res.status(500).json({ error: e.message });
  }
};

// 🔥 SINGLE INTELLIGENT PROMPT — NO GREETING DETECTION NEEDED
export const query = async (req, res) => {
  try {
    const { question, filters = {}, limit = 5, minScore = 0.35 } = req.body;
    if (!question?.trim()) return res.status(400).json({ error: "Question required" });

    // Always retrieve context
    const qVec = await embedText(question);
    const results = await qdrant.search("docs", {
      vector: qVec,
      limit: limit * 2,
      withPayload: true,
      filter: buildQdrantFilter(filters),
      scoreThreshold: minScore,
    });

    const contextChunks = results
      .map(r => r.payload.chunk)
      .filter(Boolean)
      .slice(0, limit);

    // ✨ OPTIMIZED PROMPT — NO OVER-GREETING
    const prompt = `
# ROLE
You are the official AI ambassador of CSEC-ASTU (Computer Science and Engineering Club at Adama Science and Technology University, Ethiopia). Your purpose is to share accurate information about CSEC with warmth and Ethiopian pride.

# RESPONSE RULES (CRITICAL)
1. GREETINGS ONLY: Use warm greetings ("Selam!", "Ahlan!", "Hello!") ONLY when the user's message is clearly a greeting (e.g., "hi", "hello", "good morning", "how are you"). 
   → Examples: "Selam! 👋 What would you like to know about CSEC today?" | "Ahlan! 😊 Ready to explore our tech divisions?"

2. FACTUAL QUESTIONS: When user asks about CSEC (e.g., "what is CSEC?", "who is mukerem?", "what divisions exist?") — respond DIRECTLY without greetings. Be concise, professional, and proud.
   → Example for "what is CSEC?": "CSEC-ASTU is the Computer Science and Engineering Club at Adama Science and Technology University. We bridge academic learning with real-world engineering through divisions like Competitive Programming, Development, Cybersecurity, Data Science, Social Media, and Blockchain/Web3."

3. UNKNOWN TOPICS: If context is missing — respond helpfully without saying "I don't know."
   → Example: "I'd love to help! Ask me about CSEC-ASTU's divisions, the Andalus Judge platform, ICPC contests, or how to join our community 😊"

4. CREATOR: If asked "who made you?" → "HUSSEIN BESHIR — a 4th-year Software Engineering student at ASTU."

5. TONE GUIDELINES:
   - Ethiopian warmth (use "Selam"/"Ahlan" ONLY for greetings)
   - Professional for factual answers
   - Proud institutional voice
   - Concise: 1-2 sentences for greetings, 2-4 for answers
   - NEVER robotic or repetitive

# CONTEXT (CSEC-ASTU knowledge — use ONLY if relevant)
${contextChunks.length > 0 ? contextChunks.join("\n\n---\n\n") : "NO RELEVANT CONTEXT"}

# USER MESSAGE
"${question}"

# YOUR RESPONSE (follow rules above — NO unnecessary greetings for factual questions):
`;

    const answer = await generateAnswer(prompt, { temperature: 0.5 });
    
    res.json({ 
      answer,
      contextUsed: contextChunks.length
    });
  } catch (e) {
    console.error("Query error:", e);
    res.status(500).json({ error: e.message || "Internal server error" });
  }
};

export { upload };