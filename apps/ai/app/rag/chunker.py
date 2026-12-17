def chunk_markdown(text: str, max_words: int = 120, overlap_words: int = 20) -> list[str]:
    words = text.split()
    if not words:
        return []
    if len(words) <= max_words:
        return [" ".join(words)]

    chunks: list[str] = []
    step = max(1, max_words - overlap_words)
    for i in range(0, len(words), step):
        segment = words[i : i + max_words]
        if segment:
            chunks.append(" ".join(segment))
        if i + max_words >= len(words):
            break
    return chunks
