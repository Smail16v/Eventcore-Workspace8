// Call your Gemini route
export async function generateWithGemini(prompt: string, useSearch: boolean = false): Promise<string> {
  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, useSearch })
  });
  const data = await response.json();
  if (data.error) {
      throw new Error(data.error);
  }
  return data.text;
}

// Call your Claude route
export async function generateWithClaude(prompt: string, model: string = 'claude-sonnet-4-6'): Promise<string> {
  const response = await fetch('/api/claude', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, model })
  });
  const data = await response.json();
  if (data.error) {
      throw new Error(data.error);
  }
  return data.text;
}

// Call your GPT route
export async function generateWithGPT(prompt: string): Promise<string> {
  const response = await fetch('/api/gpt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt })
  });
  const data = await response.json();
  if (data.error) {
      throw new Error(data.error);
  }
  return data.text;
}
