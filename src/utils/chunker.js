/**
 * Semantic-aware chunking with overlap
 * Preserves paragraph/sentence boundaries for better RAG quality
 */
export function chunkText(text, options = {}) {
  const {
    maxTokens = 256,
    overlapTokens = 40,
    minChunkTokens = 50
  } = options;

  const countTokens = str => Math.ceil(str.length / 4);

  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(p => p.length > 10);

  const chunks = [];
  let currentChunk = [];
  let currentTokens = 0;

  for (const para of paragraphs) {
    const paraTokens = countTokens(para);

    if (currentTokens + paraTokens <= maxTokens) {
      currentChunk.push(para);
      currentTokens += paraTokens;
      continue;
    }

    if (paraTokens > maxTokens) {
      const sentences = para
        .split(/(?<=[.!?])\s+/)
        .map(s => s.trim())
        .filter(s => s.length > 5);

      for (const sent of sentences) {
        const sentTokens = countTokens(sent);

        if (currentTokens + sentTokens > maxTokens) {
          if (currentTokens >= minChunkTokens) {
            chunks.push(currentChunk.join('\n\n'));
          }

          const overlap = getOverlap(currentChunk, overlapTokens, countTokens);
          currentChunk = overlap.length ? [overlap.join(' ')] : [];
          currentTokens = countTokens(currentChunk.join(' '));

          currentChunk.push(sent);
          currentTokens += sentTokens;
        } else {
          currentChunk.push(sent);
          currentTokens += sentTokens;
        }
      }
      continue;
    }

    if (currentTokens >= minChunkTokens) {
      chunks.push(currentChunk.join('\n\n'));
    }

    const overlap = getOverlap(currentChunk, overlapTokens, countTokens);
    currentChunk = overlap.length ? [overlap.join(' '), para] : [para];
    currentTokens = countTokens(currentChunk.join(' '));
  }

  if (currentTokens >= minChunkTokens) {
    chunks.push(currentChunk.join('\n\n'));
  }

  return chunks.filter(chunk => chunk.trim().length > 20);
}

function getOverlap(chunkArr, maxOverlapTokens, countFn) {
  let overlap = [];
  let tokens = 0;

  for (let i = chunkArr.length - 1; i >= 0; i--) {
    const tok = countFn(chunkArr[i]);
    if (tokens + tok > maxOverlapTokens) break;
    overlap.unshift(chunkArr[i]);
    tokens += tok;
  }
  return overlap;
}