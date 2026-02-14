
import { GoogleGenAI } from "@google/genai";

export default async function handler(req: any, res: any) {
  // CORS headers voor Vercel Serverless
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { contents, systemInstruction } = req.body;
    
    // De API-sleutel wordt exclusief uit de environment variable gehaald
    const apiKey = process.env.API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: 'API_KEY is niet geconfigureerd in de Vercel Environment Variables.' });
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // Gebruik gemini-3-flash-preview zoals voorgeschreven voor teksttaken
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.1,
      },
    });

    // Gebruik de .text property direct (geen methode)
    return res.status(200).json({ text: response.text });
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    return res.status(500).json({ 
      error: error.message || 'Er is een fout opgetreden bij het genereren van het antwoord.' 
    });
  }
}
