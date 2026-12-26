import { normalizeContentType } from "./csv-parser";
import type { RawEmailInput } from "./types";

function extractCharset(contentTypeHeader: string): string {
  const match = contentTypeHeader.match(/charset\s*=\s*"?([a-zA-Z0-9._-]+)"?/i);
  if (!match) {
    return "utf-8";
  }
  const charset = match[1].toLowerCase();
  if (charset === "utf8" || charset === "us-ascii" || charset === "ascii") {
    return "utf-8";
  }
  return charset;
}

function decodeBytes(bytes: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function decodeQuotedPrintable(input: string, charset: string): string {
  const withoutSoftBreaks = input.replace(/=\n/g, "");
  const bytes: number[] = [];

  for (let i = 0; i < withoutSoftBreaks.length; i += 1) {
    const ch = withoutSoftBreaks[i];
    if (
      ch === "=" &&
      i + 2 < withoutSoftBreaks.length &&
      /^[0-9A-Fa-f]{2}$/.test(withoutSoftBreaks.slice(i + 1, i + 3))
    ) {
      bytes.push(Number.parseInt(withoutSoftBreaks.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = withoutSoftBreaks.charCodeAt(i);
      if (code <= 0x7f) {
        bytes.push(code);
      } else {
        const encoded = new TextEncoder().encode(ch);
        for (const byte of encoded) {
          bytes.push(byte);
        }
      }
    }
  }

  return decodeBytes(new Uint8Array(bytes), charset);
}

function decodeBase64Body(input: string, charset: string): string {
  const compact = input.replace(/\s+/g, "");
  const buffer = Buffer.from(compact, "base64");
  return decodeBytes(new Uint8Array(buffer), charset);
}

function decodeRfc2047Header(raw: string): string {
  return raw.replace(
    /=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g,
    (_full, charset: string, encoding: string, text: string) => {
      const normalizedCharset =
        charset.toLowerCase() === "utf8" || charset.toLowerCase() === "us-ascii"
          ? "utf-8"
          : charset.toLowerCase();
      if (encoding.toUpperCase() === "B") {
        return decodeBase64Body(text, normalizedCharset);
      }
      return decodeQuotedPrintable(text.replace(/_/g, " "), normalizedCharset);
    }
  );
}

function parseHeadersAndBody(rawEntity: string): {
  headers: Map<string, string>;
  body: string;
} {
  const splitIdx = rawEntity.indexOf("\n\n");
  const rawHeaderBlock = splitIdx === -1 ? rawEntity : rawEntity.slice(0, splitIdx);
  const body = splitIdx === -1 ? "" : rawEntity.slice(splitIdx + 2);

  const unfolded = rawHeaderBlock.replace(/\n[ \t]+/g, " ");
  const headers = new Map<string, string>();

  for (const line of unfolded.split("\n")) {
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) {
      continue;
    }
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = decodeRfc2047Header(line.slice(colonIdx + 1).trim());
    headers.set(key, val);
  }

  return { headers, body };
}

function decodeBodyPayload(
  rawBody: string,
  contentTypeHeader: string,
  transferEncoding: string
): { contentType: string; decodedBody: string } {
  const ctLower = contentTypeHeader.toLowerCase();
  const encoding = transferEncoding.trim().toLowerCase();
  const charset = extractCharset(contentTypeHeader);

  if (ctLower.includes("multipart/")) {
    const boundaryMatch = contentTypeHeader.match(/boundary\s*=\s*"?([^";]+)"?/i);
    if (boundaryMatch) {
      const boundary = boundaryMatch[1];
      const parts = rawBody.split(`--${boundary}`);
      let plainCandidate: { contentType: string; decodedBody: string } | null = null;
      let htmlCandidate: { contentType: string; decodedBody: string } | null = null;

      for (const rawPart of parts.slice(1)) {
        const trimmed = rawPart.replace(/^\n/, "");
        if (trimmed.startsWith("--") || trimmed.trim().length === 0) {
          continue;
        }
        const parsedPart = parseHeadersAndBody(trimmed);
        const partCt = parsedPart.headers.get("content-type") ?? "text/plain";
        const partEnc = parsedPart.headers.get("content-transfer-encoding") ?? "7bit";
        const decoded = decodeBodyPayload(parsedPart.body, partCt, partEnc);

        if (decoded.contentType === "text/plain" && !plainCandidate) {
          plainCandidate = decoded;
        } else if (decoded.contentType === "text/html" && !htmlCandidate) {
          htmlCandidate = decoded;
        }
      }

      if (plainCandidate) {
        return plainCandidate;
      }
      if (htmlCandidate) {
        return htmlCandidate;
      }
    }
  }

  let decodedBody = rawBody;
  if (encoding === "quoted-printable") {
    decodedBody = decodeQuotedPrintable(rawBody, charset);
  } else if (encoding === "base64") {
    decodedBody = decodeBase64Body(rawBody, charset);
  }

  return {
    contentType: normalizeContentType(contentTypeHeader),
    decodedBody: decodedBody.replace(/\r\n/g, "\n").replace(/\r/g, "\n"),
  };
}

function splitMboxMessages(content: string): string[] {
  const normalized = content
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  const lines = normalized.split("\n");
  const messages: string[] = [];
  let current: string[] = [];

  for (const line of lines) {
    const isEnvelope = /^From \S+ .+/.test(line);
    if (isEnvelope) {
      if (current.length > 0) {
        const block = current.join("\n").replace(/\n+$/, "");
        if (block.trim().length > 0) {
          messages.push(block);
        }
        current = [];
      }
      continue;
    }

    // Unescape mboxo/mboxrd ">From " lines inside message bodies.
    if (/^>+From /.test(line)) {
      current.push(line.slice(1));
    } else {
      current.push(line);
    }
  }

  if (current.length > 0) {
    const block = current.join("\n").replace(/\n+$/, "");
    if (block.trim().length > 0) {
      messages.push(block);
    }
  }

  return messages;
}

export function parseRawEmailMbox(content: string): RawEmailInput[] {
  const blocks = splitMboxMessages(content);
  if (blocks.length === 0) {
    throw new Error("MBOX file did not contain any email messages.");
  }

  return blocks.map((block, idx) => {
    const { headers, body } = parseHeadersAndBody(block);
    const contentTypeHeader = headers.get("content-type") ?? "text/plain";
    const transferEncoding = headers.get("content-transfer-encoding") ?? "7bit";
    const { contentType, decodedBody } = decodeBodyPayload(
      body,
      contentTypeHeader,
      transferEncoding
    );

    return {
      sourceRowNumber: idx + 1,
      messageId: (headers.get("message-id") ?? "").trim(),
      sender: (headers.get("from") ?? "").trim(),
      recipient: (headers.get("to") ?? "").trim(),
      emailDateRaw: (headers.get("date") ?? "").trim(),
      subject: (headers.get("subject") ?? "").trim(),
      contentType,
      rawBody: decodedBody,
    };
  });
}
