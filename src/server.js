import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { initQdrant } from "./config/qdrantClient.js";
import { ingestText, ingestPDF, query, upload } from "./controllers/ragController.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Initialize Qdrant on startup
await initQdrant();

// Routes
app.post("/api/rag/ingest-text", ingestText);
app.post("/api/rag/ingest-pdf", upload.single("pdf"), ingestPDF);
app.post("/api/rag/query", query);

// Health check
app.get("/", (req, res) => {
  res.json({ status: "CSEC-ASTU RAG API running ✅", version: "1.0.0" });
});

const port = process.env.PORT || 5111;
app.listen(port, () => {
  console.log(`🚀 CSEC-ASTU RAG API running on http://localhost:${port}`);
  console.log(`   Endpoints:`);
  console.log(`   - POST /api/rag/ingest-text`);
  console.log(`   - POST /api/rag/ingest-pdf (multipart/form-data)`);
  console.log(`   - POST /api/rag/query`);
});