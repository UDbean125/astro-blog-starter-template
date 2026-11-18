import type { APIRoute } from 'astro';

const ELEVENLABS_VOICE_ID = 'smW9HWtDdL6aPelXioDK';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const env = (locals as any).runtime?.env;
    const apiKey = env?.ELEVENLABS_API_KEY || '';

    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'ELEVENLABS_API_KEY not configured.' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const sampleText = "Hey, welcome to Hennigan's Huddle. Here's a quick preview of what this voice sounds like for your daily news briefing.";

    const elResponse = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}`, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg',
      },
      body: JSON.stringify({
        text: sampleText,
        model_id: 'eleven_turbo_v2',
        // 2026-07-02 (Bryan): lightened for playful humor delivery (stability 0.70->0.40, style 0.30->0.60). Keep in sync with digest_output.py / regen_voice.py / podcast.ts.
        voice_settings: { stability: 0.40, similarity_boost: 0.85, style: 0.60 },
      }),
    });

    if (!elResponse.ok) throw new Error(`ElevenLabs error: ${elResponse.status}`);
    return new Response(await elResponse.arrayBuffer(), { headers: { 'Content-Type': 'audio/mpeg' } });
  } catch (error: any) {
    console.error('Voice preview error:', error?.message);
    return new Response(JSON.stringify({ error: 'Preview failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
