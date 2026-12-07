import OpenAI from 'openai';

import type { AiUsage } from './types';

export interface TranscribeRequest {
  audio: File;
  /** ISO-639-1 code when the speaker picked one (es, en); omit to let the model detect it. */
  language?: string;
  /** Terms the speaker may say: work types, brand and product names, team jargon. */
  keywords: string[];
}

export interface TranscribeResult {
  text: string;
  usage: AiUsage;
}

/**
 * Speech to text with OpenAI. The words go in twice on purpose: as `keywords` and inside a
 * prompt that says what the talk is about. With the word list alone the model bends similar
 * sounds to a listed term ("shelf talker" came out as "sell sheet"); with the prompt it does
 * not. Models before `gpt-transcribe` take only the prompt, and they repeat it back on silent
 * audio, so stay on `gpt-transcribe` unless a test says otherwise.
 */
export class OpenAiTranscriber {
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(options: { apiKey: string; model: string }) {
    this.model = options.model;
    this.client = new OpenAI({ apiKey: options.apiKey, timeout: 60_000, maxRetries: 1 });
  }

  async transcribe(req: TranscribeRequest): Promise<TranscribeResult> {
    const { model } = this;
    const prompt = `Creative requests in Spanish, English or both mixed in one sentence. Terms: ${req.keywords.join(', ')}.`;
    const hints = model.startsWith('gpt-transcribe')
      ? {
          keywords: req.keywords,
          prompt,
          ...(req.language ? { language: req.language } : { languages: ['es', 'en'] }),
        }
      : { prompt, ...(req.language && { language: req.language }) };
    const res = await this.client.audio.transcriptions.create({
      file: req.audio,
      model,
      response_format: 'json',
      ...hints,
    });
    const usage = res.usage;
    return {
      text: res.text.trim(),
      usage: {
        model,
        inputTokens: usage?.type === 'tokens' ? usage.input_tokens : 0,
        outputTokens: usage?.type === 'tokens' ? usage.output_tokens : 0,
        ...(usage?.type === 'duration' && { audioSeconds: usage.seconds }),
      },
    };
  }
}
