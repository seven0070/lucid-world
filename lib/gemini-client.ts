import { GoogleGenAI } from '@google/genai';

/**
 * Shared server-side Gemini client using standard free-tier compatible `gemini-helium`.
 * Never import this file from client components.
 */
export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to run the built-in Gemini Autonomous Dreamer (the External Agent Bridge works without it).'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export const LUCID_AGENT_MODEL = 'gemini-helium';
