import express from "express";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  // Explicitly block access to any file starting with a dot (.env)
  app.get(/^\/\.env/, (req, res) => {
    res.status(403).send('Access Denied');
  });

  // Increase payload limit for large prompts
  app.use(express.json({ limit: '50mb' }));

  // --- API ROUTES ---

  // A. Gemini (Google)
  app.post("/api/gemini", async (req, res) => {
    try {
      const { prompt, useSearch } = req.body;
      
      // 1. Initialize with the API Key
      const ai = process.env.GEMINI_API_KEY 
        ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
        : new GoogleGenAI({});
      
      // 2. Call the model
      const requestParams: any = {
        model: 'gemini-3.1-pro-preview',
        contents: prompt,
      };
      if (useSearch) {
        requestParams.tools = [{ googleSearch: {} }];
      }
      const response = await ai.models.generateContent(requestParams);
      
      // 3. Send text back to the frontend
      res.json({ text: response.text || '' });
    } catch (error: any) {
      console.error("Gemini Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // B. Claude (Anthropic)
  app.post("/api/claude", async (req, res) => {
    try {
      const { prompt, model } = req.body;
      const apiKey = process.env.CLAUDE_API_KEY || '';

      // 1. Model Settings
      const targetModel = model || "claude-sonnet-4-6";
      const maxTokens = targetModel === "claude-opus-4-6" ? 16384 : 8192;

      // 2. Call the Anthropic API
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: maxTokens,
          temperature: 0.1, // Low temperature for factual, consistent output
          system: `You are an expert data analyst and UI/UX developer specializing in event survey analysis...`,
          messages: [{ role: 'user', content: prompt }]
        })
      });

      // 3. Parse the specific Claude response format
      const resultData = await response.json();
      
      if (resultData.error) {
          throw new Error(resultData.error.message || JSON.stringify(resultData.error));
      }

      const text = resultData.content
        .filter((block: any) => block.type === 'text')
        .map((block: any) => block.text)
        .join('\n');
      
      res.json({ text });
    } catch (error: any) {
      console.error("Claude Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // C. GPT (OpenAI)
  app.post("/api/gpt", async (req, res) => {
    try {
      const { prompt } = req.body;
      const apiKey = process.env.OPENAI_API_KEY || '';

      // 1. Call the OpenAI API
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-5.4',
          messages: [{ role: 'user', content: prompt }]
        })
      });

      // 2. Parse the specific OpenAI response format
      const resultData = await response.json();
      
      if (resultData.error) {
          throw new Error(resultData.error.message || JSON.stringify(resultData.error));
      }

      res.json({ text: resultData.choices[0]?.message?.content || '' });
    } catch (error: any) {
      console.error("GPT Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // D. Qualtrics Proxy
  app.all("/api/qualtrics/*all", async (req, res) => {
    const BASE_URL = "https://pgatour.co1.qualtrics.com";
    const API_KEY = process.env.QUALTRICS_API_KEY;

    if (!API_KEY) {
      return res.status(500).json({ error: "QUALTRICS_API_KEY missing on server." });
    }

    // 1. Clean the path to prevent double slashes (e.g. .com//API)
    let paramsAll = (req.params as any).all;
    let rawPath = Array.isArray(paramsAll) ? paramsAll.join('/') : (paramsAll || "");
    if (typeof rawPath !== 'string') rawPath = String(rawPath);
    if (rawPath.startsWith('/')) rawPath = rawPath.substring(1);
    
    // 2. Only add '?' if there are actual query parameters
    const queryString = new URLSearchParams(req.query as any).toString();
    const url = `${BASE_URL}/${rawPath}${queryString ? '?' + queryString : ''}`;

    try {
      const response = await fetch(url, {
        method: req.method,
        headers: {
          "X-API-TOKEN": API_KEY,
          "Accept": "application/json",
          "Content-Type": "application/json",
        },
        // Only attach body for non-GET requests
        body: (req.method !== 'GET' && req.method !== 'HEAD') ? JSON.stringify(req.body) : undefined
      });

      res.status(response.status);
      
      // Forward specific headers to allow client to process (e.g. Content-Type for blobs)
      const contentType = response.headers.get("content-type");
      if (contentType) res.setHeader("content-type", contentType);

      const contentDisposition = response.headers.get("content-disposition");
      if (contentDisposition) res.setHeader("content-disposition", contentDisposition);

      const data = await response.arrayBuffer();
      res.send(Buffer.from(data));
    } catch (error) {
      console.error("Qualtrics Proxy Error:", error);
      res.status(500).json({ error: "Internal Proxy Error" });
    }
  });

  // --- VITE MIDDLEWARE ---
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(Number(PORT), "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
