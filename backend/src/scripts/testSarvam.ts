import "dotenv/config";

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

async function run(): Promise<void> {
  const apiKey = process.env.SARVAM_API_KEY?.trim();

  if (!apiKey) {
    console.error("SARVAM_API_KEY is not set in backend/.env. Add your key and re-run.");
    process.exit(1);
  }

  let response: Response;
  try {
    response = await fetch("https://api.sarvam.ai/v2/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        model: "sarvam-105b-conversations",
        messages: [
          {
            role: "user",
            content: "Reply in one short sentence confirming the CareerOS connection works.",
          },
        ],
      }),
    });
  } catch (err: unknown) {
    const label = err instanceof Error ? err.name : "NetworkError";
    console.error(`Failed to reach Sarvam API (${label}).`);
    process.exit(1);
  }

  if (!response.ok) {
    console.error(`Sarvam API returned HTTP ${response.status}. Check your key and quota.`);
    process.exit(1);
  }

  let data: ChatCompletionResponse;
  try {
    data = (await response.json()) as ChatCompletionResponse;
  } catch {
    console.error("Sarvam API returned a non-JSON response.");
    process.exit(1);
  }

  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    console.error("Sarvam API responded without assistant message content.");
    process.exit(1);
  }

  console.log(content);
}

void run();

